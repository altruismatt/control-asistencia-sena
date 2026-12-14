import { deduplicatePreviewRows, parseTableRowsToApprentices } from './apprenticeParser.js';

/**
 * Extrae aprendices desde hojas de cálculo (.xlsx, .xls, .ods) directamente en el navegador.
 * Recorre todas las hojas del libro para reunir aprendices únicos y detectar Ficha/Programa Formativo.
 */
export async function extractApprenticesFromWorkbookArrayBuffer(arrayBuffer, options = {}) {
  const { fichaToIgnore = '' } = options;
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });

  const allRows = [];
  let detectedFicha = '';
  let detectedPrograma = '';
  let totalRawRows = 0;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const matrix = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });

    const parsed = parseTableRowsToApprentices(matrix, {
      fichaToIgnore: fichaToIgnore || detectedFicha,
      source: 'excel',
    });

    if (!detectedFicha && parsed.detectedFicha) detectedFicha = parsed.detectedFicha;
    if (!detectedPrograma && parsed.detectedPrograma) detectedPrograma = parsed.detectedPrograma;
    totalRawRows += parsed.totalRawRows ?? parsed.rows.length;
    if (parsed.rows.length > 0) {
      allRows.push(...parsed.rows);
    }
  }

  const uniqueRows = deduplicatePreviewRows(allRows);

  return {
    rows: uniqueRows,
    detectedFicha,
    detectedPrograma,
    sheetCount: workbook.SheetNames.length,
    totalRawRows,
    duplicatesRemoved: Math.max(0, totalRawRows - uniqueRows.length),
  };
}

export async function extractApprenticesFromSpreadsheet(file, options = {}) {
  const buffer = await file.arrayBuffer();
  return extractApprenticesFromWorkbookArrayBuffer(buffer, options);
}
