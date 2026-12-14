import JSZip from 'jszip';
import {
  deduplicatePreviewRows,
  detectFichaFromText,
  detectProgramaFromText,
  parseTableRowsToApprentices,
  parseTextLinesToApprentices,
} from './apprenticeParser.js';

function decodeXmlEntities(str) {
  return String(str ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&nbsp;/g, ' ');
}

function stripXmlTags(xml) {
  return decodeXmlEntities(
    String(xml ?? '')
      .replace(/<w:tab[^>]*\/>/gi, ' ')
      .replace(/<w:br[^>]*\/>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrae filas de tablas y párrafos de word/document.xml para detectar aprendices en archivos .docx.
 */
export function parseWordXmlToApprentices(xmlContent, options = {}) {
  const { fichaToIgnore = '' } = options;
  const xml = String(xmlContent ?? '');

  // Extraer texto general para detectar Ficha y Programa si vienen en el documento
  const allParagraphMatches = [...xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/gi)];
  const allParagraphLines = allParagraphMatches.map((m) => stripXmlTags(m[1])).filter(Boolean);
  const fullText = allParagraphLines.join('\n');

  let detectedFicha = detectFichaFromText(fullText);
  let detectedPrograma = detectProgramaFromText(fullText);
  const effectiveIgnoreFicha = fichaToIgnore || detectedFicha;

  // 1. Extraer tablas de Word (<w:tbl> -> <w:tr> -> <w:tc>)
  const tables = [...xml.matchAll(/<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>/gi)];
  const tableRowsDetected = [];
  let totalRawRows = 0;

  for (const tableMatch of tables) {
    const trMatches = [...tableMatch[1].matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/gi)];
    const matrix = trMatches.map((tr) => {
      const tcMatches = [...tr[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/gi)];
      return tcMatches.map((tc) => stripXmlTags(tc[1]));
    });

    const parsedTable = parseTableRowsToApprentices(matrix, {
      fichaToIgnore: effectiveIgnoreFicha || detectedFicha,
      source: 'word',
    });

    if (!detectedFicha && parsedTable.detectedFicha) detectedFicha = parsedTable.detectedFicha;
    if (!detectedPrograma && parsedTable.detectedPrograma) {
      detectedPrograma = parsedTable.detectedPrograma;
    }
    totalRawRows += parsedTable.totalRawRows ?? parsedTable.rows.length;

    if (parsedTable.rows.length > 0) {
      tableRowsDetected.push(...parsedTable.rows);
    }
  }

  if (tableRowsDetected.length > 0) {
    const uniqueRows = deduplicatePreviewRows(tableRowsDetected);
    return {
      rows: uniqueRows,
      detectedFicha,
      detectedPrograma,
      totalRawRows,
      duplicatesRemoved: Math.max(0, totalRawRows - uniqueRows.length),
    };
  }

  // 2. Respaldo: si el documento no usa tablas, analizar párrafos de texto
  const rawParagraphRows = parseTextLinesToApprentices(allParagraphLines, {
    fichaToIgnore: effectiveIgnoreFicha,
    source: 'word',
    deduplicate: false,
  });
  const uniqueRows = deduplicatePreviewRows(rawParagraphRows);
  return {
    rows: uniqueRows,
    detectedFicha,
    detectedPrograma,
    totalRawRows: rawParagraphRows.length,
    duplicatesRemoved: rawParagraphRows.length - uniqueRows.length,
  };
}

/**
 * Lee un archivo Word (.docx) directamente en el navegador mediante JSZip.
 */
export async function extractApprenticesFromDocx(file, options = {}) {
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);
  const documentXmlFile = zip.file('word/document.xml');

  if (!documentXmlFile) {
    throw new Error('El archivo .docx no contiene un documento válido (word/document.xml).');
  }

  const xmlContent = await documentXmlFile.async('string');
  return parseWordXmlToApprentices(xmlContent, options);
}
