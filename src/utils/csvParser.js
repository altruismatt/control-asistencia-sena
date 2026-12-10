import {
  parseTableRowsToApprentices,
  parseTextLinesToApprentices,
} from './apprenticeParser.js';

/**
 * Lee un archivo de texto/CSV manejando UTF-8 y respaldo ISO-8859-1 / Windows-1252.
 */
export async function readFileTextSmart(file) {
  const buffer = await file.arrayBuffer();
  const utf8Text = new TextDecoder('utf-8').decode(buffer);
  if (utf8Text.includes('\uFFFD')) {
    return new TextDecoder('windows-1252').decode(buffer);
  }
  return utf8Text.replace(/^\uFEFF/, '');
}

function detectDelimiter(sampleLines) {
  const delimiters = [';', ',', '\t', '|'];
  let bestDelimiter = ',';
  let bestScore = -1;

  for (const delim of delimiters) {
    const counts = sampleLines.slice(0, 8).map((line) => line.split(delim).length - 1);
    const total = counts.reduce((acc, n) => acc + n, 0);
    if (total > bestScore) {
      bestScore = total;
      bestDelimiter = delim;
    }
  }

  return bestScore > 0 ? bestDelimiter : ',';
}

function splitCsvLine(line, delimiter) {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parsea texto CSV/TSV a filas de vista previa de aprendices.
 */
export function parseCsvTextToApprentices(text, fichaToIgnore = '') {
  const result = parseCsvTextDetailed(text, fichaToIgnore);
  return result.rows;
}

/**
 * Parsea texto CSV/TSV devolviendo filas, ficha y programa formativo detectados si existen en el archivo.
 */
export function parseCsvTextDetailed(text, fichaToIgnore = '') {
  const rawLines = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return { rows: [], detectedFicha: '', detectedPrograma: '' };
  }

  const delimiter = detectDelimiter(rawLines);
  const rows2d = rawLines.map((line) => splitCsvLine(line, delimiter));
  return parseTableRowsToApprentices(rows2d, { fichaToIgnore, source: 'csv' });
}

/**
 * Parsea texto plano (.txt o pegado libre) detectando automáticamente si es delimitado o línea por línea.
 */
export function parsePlainTextDetailed(text, fichaToIgnore = '') {
  const lines = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { rows: [], detectedFicha: '', detectedPrograma: '' };
  }

  const looksDelimited = lines.some(
    (l) => l.includes(';') || l.includes(',') || l.includes('\t') || l.includes('|')
  );

  if (looksDelimited) {
    return parseCsvTextDetailed(text, fichaToIgnore);
  }

  return {
    rows: parseTextLinesToApprentices(lines, { fichaToIgnore, source: 'txt' }),
    detectedFicha: '',
    detectedPrograma: '',
  };
}
