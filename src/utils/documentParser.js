import {
  deduplicatePreviewRows,
  detectFichaFromText,
  detectProgramaFromText,
  parseTableRowsToApprentices,
  parseTextLinesToApprentices,
} from './apprenticeParser.js';
import {
  parseCsvTextDetailed,
  parsePlainTextDetailed,
  readFileTextSmart,
} from './csvParser.js';
import { extractApprenticesFromPdf } from './pdfParser.js';
import { extractApprenticesFromSpreadsheet } from './spreadsheetParser.js';
import { extractApprenticesFromDocx } from './wordParser.js';

export const ACCEPTED_DOCUMENT_TYPES =
  '.pdf,.xlsx,.xls,.ods,.docx,.csv,.tsv,.txt,.html,.htm,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv,text/plain';

function extractHtmlRows(htmlText, options = {}) {
  const { fichaToIgnore = '' } = options;
  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));

  if (tables.length > 0) {
    const collected = [];
    let detectedFicha = '';
    let detectedPrograma = '';
    let totalRawRows = 0;

    for (const table of tables) {
      const matrix = Array.from(table.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.querySelectorAll('th, td')).map((cell) =>
          (cell.textContent || '').replace(/\s+/g, ' ').trim()
        )
      );
      const parsed = parseTableRowsToApprentices(matrix, {
        fichaToIgnore: fichaToIgnore || detectedFicha,
        source: 'html',
      });
      if (!detectedFicha && parsed.detectedFicha) detectedFicha = parsed.detectedFicha;
      if (!detectedPrograma && parsed.detectedPrograma) detectedPrograma = parsed.detectedPrograma;
      totalRawRows += parsed.totalRawRows ?? parsed.rows.length;
      if (parsed.rows.length > 0) collected.push(...parsed.rows);
    }

    if (collected.length > 0) {
      const uniqueRows = deduplicatePreviewRows(collected);
      return {
        rows: uniqueRows,
        detectedFicha,
        detectedPrograma,
        totalRawRows,
        duplicatesRemoved: Math.max(0, totalRawRows - uniqueRows.length),
      };
    }
  }

  const bodyText = doc.body?.innerText || doc.body?.textContent || '';
  const detectedFicha = detectFichaFromText(bodyText);
  const detectedPrograma = detectProgramaFromText(bodyText);
  const rawFallbackRows = parseTextLinesToApprentices(bodyText.split(/\r?\n/), {
    fichaToIgnore: fichaToIgnore || detectedFicha,
    source: 'html',
    deduplicate: false,
  });
  const uniqueRows = deduplicatePreviewRows(rawFallbackRows);
  return {
    rows: uniqueRows,
    detectedFicha,
    detectedPrograma,
    totalRawRows: rawFallbackRows.length,
    duplicatesRemoved: rawFallbackRows.length - uniqueRows.length,
  };
}

/**
 * Analiza automáticamente archivos PDF, Excel (.xlsx/.xls/.ods), Word (.docx), CSV, TXT o HTML
 * directamente en el navegador para construir el listado editable de aprendices.
 */
export async function extractApprenticesFromDocument(file, options = {}) {
  const { fichaToIgnore = '', onProgress } = options;
  const fileName = String(file?.name ?? '').toLowerCase();
  const ext = fileName.includes('.') ? fileName.slice(fileName.lastIndexOf('.')) : '';

  if (ext === '.doc') {
    throw new Error(
      'El formato .doc antiguo (Word 97-2003) no se puede leer directamente en el navegador. Guárdalo como .docx o PDF desde Word e inténtalo de nuevo.'
    );
  }

  if (ext === '.pdf' || file.type === 'application/pdf') {
    const result = await extractApprenticesFromPdf(file, { fichaToIgnore, onProgress });
    return {
      ...result,
      fileTypeLabel: 'PDF',
      detailText: `${result.numPages} página(s)`,
    };
  }

  if (ext === '.docx') {
    if (typeof onProgress === 'function') onProgress({ message: 'Leyendo documento Word (.docx)...' });
    const result = await extractApprenticesFromDocx(file, { fichaToIgnore });
    return {
      ...result,
      fileTypeLabel: 'Word (.docx)',
      detailText: 'documento Word',
    };
  }

  if (ext === '.xlsx' || ext === '.xls' || ext === '.ods') {
    if (typeof onProgress === 'function') onProgress({ message: 'Leyendo hoja de cálculo...' });
    // Algunos reportes .xls antiguos de portales web en realidad contienen HTML por dentro
    if (ext === '.xls') {
      const headText = await file.slice(0, 512).text();
      if (/^\s*(?:<!doctype|<html|<table|<meta)/i.test(headText)) {
        const htmlText = await readFileTextSmart(file);
        const result = extractHtmlRows(htmlText, { fichaToIgnore });
        return {
          ...result,
          fileTypeLabel: 'Excel HTML (.xls)',
          detailText: 'tabla HTML exportada',
        };
      }
    }
    const result = await extractApprenticesFromSpreadsheet(file, { fichaToIgnore });
    return {
      ...result,
      fileTypeLabel: `Excel (${ext})`,
      detailText: `${result.sheetCount} hoja(s)`,
    };
  }

  if (ext === '.html' || ext === '.htm') {
    const htmlText = await readFileTextSmart(file);
    const result = extractHtmlRows(htmlText, { fichaToIgnore });
    return {
      ...result,
      fileTypeLabel: 'HTML',
      detailText: 'documento web',
    };
  }

  if (ext === '.csv' || ext === '.tsv') {
    const text = await readFileTextSmart(file);
    const result = parseCsvTextDetailed(text, fichaToIgnore);
    return {
      ...result,
      fileTypeLabel: ext.toUpperCase().replace('.', ''),
      detailText: 'archivo delimitado',
    };
  }

  if (ext === '.txt' || file.type === 'text/plain') {
    const text = await readFileTextSmart(file);
    const result = parsePlainTextDetailed(text, fichaToIgnore);
    return {
      ...result,
      fileTypeLabel: 'TXT',
      detailText: 'texto plano',
    };
  }

  throw new Error(
    `Formato no soportado (${ext || 'desconocido'}). Usa PDF, Excel (.xlsx, .xls, .ods), Word (.docx), CSV, TXT o HTML.`
  );
}
