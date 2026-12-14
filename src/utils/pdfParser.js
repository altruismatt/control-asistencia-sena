import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  deduplicatePreviewRows,
  detectFichaFromText,
  detectProgramaFromText,
  parseTableRowsToApprentices,
  parseTextLinesToApprentices,
} from './apprenticeParser.js';

GlobalWorkerOptions.workerSrc = pdfjsWorker;

const ROW_Y_TOLERANCE = 4;

/**
 * Reconstruye líneas visuales ordenadas de arriba hacia abajo y de izquierda a derecha
 * a partir de los elementos de texto devueltos por pdfjs-dist.
 */
export function reconstructLinesFromPdfItems(items) {
  const positioned = [];

  for (const item of items) {
    const str = typeof item?.str === 'string' ? item.str : '';
    if (!str.trim()) continue;
    const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
    const x = Number(transform[4]) || 0;
    const y = Number(transform[5]) || 0;
    const width = Number(item.width) || 0;
    positioned.push({ str, x, y, width });
  }

  // Ordenar por Y descendente (arriba a abajo en PDF) y luego X ascendente
  positioned.sort((a, b) => {
    if (Math.abs(b.y - a.y) > ROW_Y_TOLERANCE) {
      return b.y - a.y;
    }
    return a.x - b.x;
  });

  const rows = [];
  for (const item of positioned) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow.y - item.y) <= ROW_Y_TOLERANCE) {
      lastRow.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  return rows
    .map((row) => {
      row.items.sort((a, b) => a.x - b.x);
      let line = '';
      let prev = null;

      for (const item of row.items) {
        if (!prev) {
          line = item.str;
        } else {
          const gap = item.x - (prev.x + prev.width);
          const alreadyHasSpace = /\s$/.test(line) || /^\s/.test(item.str);
          if (!alreadyHasSpace && gap > 2) {
            line += gap > 14 ? '\t' : ' ';
          }
          line += item.str;
        }
        prev = item;
      }

      return line.trim();
    })
    .filter(Boolean);
}

/**
 * Lee un archivo PDF en el navegador con pdfjs-dist, extrae sus líneas
 * y detecta aprendices (documento de 6 a 12 dígitos + nombre completo).
 */
export async function extractApprenticesFromPdf(file, options = {}) {
  const { fichaToIgnore = '', onProgress } = options;
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const allLines = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const pageLines = reconstructLinesFromPdfItems(textContent.items || []);
    allLines.push(...pageLines);

    if (typeof onProgress === 'function') {
      onProgress({ page: pageNum, totalPages: pdf.numPages });
    }
  }

  const fullText = allLines.join('\n');
  let detectedFicha = detectFichaFromText(fullText);
  let detectedPrograma = detectProgramaFromText(fullText);
  const effectiveIgnoreFicha = fichaToIgnore || detectedFicha;

  // Si el PDF tiene columnas separadas con tabuladores y encabezados reconocibles, usar parser tabular
  if (allLines.some((l) => l.includes('\t'))) {
    const tabMatrix = allLines.map((l) => l.split('\t').map((cell) => cell.trim()));
    const tableParsed = parseTableRowsToApprentices(tabMatrix, {
      fichaToIgnore: effectiveIgnoreFicha,
      source: 'pdf',
      requireHeaders: true,
    });
    if (tableParsed.usedTableHeaders && tableParsed.rows.length > 0) {
      if (!detectedFicha && tableParsed.detectedFicha) detectedFicha = tableParsed.detectedFicha;
      if (!detectedPrograma && tableParsed.detectedPrograma) {
        detectedPrograma = tableParsed.detectedPrograma;
      }
      return {
        rows: tableParsed.rows,
        numPages: pdf.numPages,
        detectedFicha,
        detectedPrograma,
        rawLinesCount: allLines.length,
        totalRawRows: tableParsed.totalRawRows,
        duplicatesRemoved: tableParsed.duplicatesRemoved,
      };
    }
  }

  const rawRows = parseTextLinesToApprentices(allLines, {
    fichaToIgnore: effectiveIgnoreFicha,
    source: 'pdf',
    deduplicate: false,
  });
  const rows = deduplicatePreviewRows(rawRows);

  return {
    rows,
    numPages: pdf.numPages,
    detectedFicha,
    detectedPrograma,
    rawLinesCount: allLines.length,
    totalRawRows: rawRows.length,
    duplicatesRemoved: rawRows.length - rows.length,
  };
}
