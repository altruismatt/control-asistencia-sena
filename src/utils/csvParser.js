import {
  deduplicatePreviewRows,
  detectFichaFromText,
  detectProgramaFromText,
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
    let total = 0;
    for (const line of sampleLines.slice(0, 8)) {
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (!inQuotes && ch === delim) total += 1;
      }
    }
    if (total > bestScore) {
      bestScore = total;
      bestDelimiter = delim;
    }
  }

  return bestScore > 0 ? bestDelimiter : ',';
}

function parseCsvToMatrix(text, delimiter) {
  const rows = [];
  let currentRow = [];
  let currentCell = '';
  let inQuotes = false;
  const input = String(text ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '"') {
      if (inQuotes && input[i + 1] === '"') {
        currentCell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\n' && !inQuotes) {
      currentRow.push(currentCell.trim());
      if (currentRow.some(Boolean)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some(Boolean)) {
    rows.push(currentRow);
  }

  return rows;
}

/**
 * Parsea texto CSV/TSV a filas de vista previa de aprendices.
 */
export function parseCsvTextToApprentices(text, fichaToIgnore = '') {
  const result = parseCsvTextDetailed(text, fichaToIgnore);
  return result.rows;
}

/**
 * Parsea texto CSV/TSV devolviendo filas únicas, ficha y programa formativo detectados si existen en el archivo.
 */
export function parseCsvTextDetailed(text, fichaToIgnore = '') {
  const rawLines = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return {
      rows: [],
      detectedFicha: '',
      detectedPrograma: '',
      totalRawRows: 0,
      duplicatesRemoved: 0,
    };
  }

  const delimiter = detectDelimiter(rawLines);
  const rows2d = parseCsvToMatrix(text, delimiter);
  return parseTableRowsToApprentices(rows2d, { fichaToIgnore, source: 'csv' });
}

/**
 * Parsea texto plano (.txt o pegado libre) detectando automáticamente si es delimitado o línea por línea.
 */
export function parsePlainTextDetailed(text, fichaToIgnore = '') {
  const cleanText = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = cleanText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      rows: [],
      detectedFicha: '',
      detectedPrograma: '',
      totalRawRows: 0,
      duplicatesRemoved: 0,
    };
  }

  const looksDelimited = lines.some(
    (l) => l.includes(';') || l.includes(',') || l.includes('\t') || l.includes('|')
  );

  if (looksDelimited) {
    return parseCsvTextDetailed(cleanText, fichaToIgnore);
  }

  const detectedFicha = detectFichaFromText(cleanText);
  const detectedPrograma = detectProgramaFromText(cleanText);
  const rawRows = parseTextLinesToApprentices(lines, {
    fichaToIgnore: fichaToIgnore || detectedFicha,
    source: 'txt',
    deduplicate: false,
  });
  const rows = deduplicatePreviewRows(rawRows);

  return {
    rows,
    detectedFicha,
    detectedPrograma,
    totalRawRows: rawRows.length,
    duplicatesRemoved: rawRows.length - rows.length,
  };
}
