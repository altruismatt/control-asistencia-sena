/**
 * Utilidades compartidas de limpieza, detección y validación de aprendices
 * (usadas por PDF, Excel, Word, CSV, HTML y pegado rápido).
 */

const DOC_TYPES_REGEX = /\b(?:C\.?\s*C\.?|T\.?\s*I\.?|C\.?\s*E\.?|P\.?\s*E\.?\s*P\.?|P\.?\s*P\.?\s*T\.?|P\.?\s*A\.?\s*S\.?|R\.?\s*C\.?|N\.?\s*I\.?\s*T\.?|D\.?\s*N\.?\s*I\.?)\b/gi;

const SOFIA_STATUS_REGEX = /\b(?:EN\s+FORMACI[OÓ]N|POR\s+CERTIFICAR|CERTIFICADO|CANCELADO|RETIRO\s+VOLUNTARIO|TRASLADADO|APLAZADO|INDUC[C]I[OÓ]N|CONDICIONADO|DESERTADO|ACTIVO|INACTIVO)\b/gi;

const HEADER_OR_NOISE_REGEX = /^(?:REPORTE\s+DE\s+APRENDICES|LISTADO\s+DE\s+APRENDICES|SERVICIO\s+NACIONAL\s+DE\s+APRENDIZAJE|SOFIA\s*PLUS|P[AÁ]GINA\s+\d+|FECHA\s+DE\s+GENERACI[OÓ]N|CENTRO\s+DE\s+FORMACI[OÓ]N|REGIONAL\s+|PROGRAMA\s+DE\s+FORMACI[OÓ]N|ESTADO\s+APRENDIZ|TIPO\s+DE?\s*DOCUMENTO|N[UÚ]MERO\s+DE\s+DOCUMENTO|NOMBRES?\s+Y\s+APELLIDOS?|APELLIDOS?\s+Y\s+NOMBRES?|TOTAL\s+APRENDICES)/i;

const SPANISH_CONNECTORS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'san', 'santa']);

/**
 * Limpia un número de documento dejando solo dígitos (6 a 12 caracteres cuando es válido).
 */
export function cleanDocumento(raw) {
  const value = String(raw ?? '').trim();
  return value.replace(/[.\s,]/g, '').replace(/\D/g, '');
}

/**
 * Formatea un nombre en Title Case legible manteniendo conectores españoles.
 */
export function formatNombre(raw) {
  const cleaned = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  return cleaned
    .split(' ')
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && SPANISH_CONNECTORS.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/**
 * Valida si un documento tiene entre 6 y 12 dígitos numéricos.
 */
export function isValidDocumento(documento) {
  return /^\d{6,12}$/.test(String(documento ?? '').trim());
}

/**
 * Valida si un nombre tiene al menos 3 caracteres y 2 letras.
 */
export function isValidNombre(nombre) {
  const trimmed = String(nombre ?? '').trim();
  return trimmed.length >= 3 && /[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]{2,}/.test(trimmed);
}

/**
 * Construye una fila editable con ID local único.
 */
export function createPreviewRow(documento = '', nombre = '', source = 'manual') {
  return {
    tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    documento: cleanDocumento(documento),
    nombre: formatNombre(nombre),
    source,
  };
}

/**
 * Calcula estado de validación y duplicados sobre la lista actual de vista previa.
 */
export function evaluatePreviewRows(rows) {
  const docCounts = new Map();
  for (const row of rows) {
    const doc = cleanDocumento(row.documento);
    if (doc) {
      docCounts.set(doc, (docCounts.get(doc) || 0) + 1);
    }
  }

  return rows.map((row) => {
    const doc = cleanDocumento(row.documento);
    const validDoc = isValidDocumento(doc);
    const validName = isValidNombre(row.nombre);
    const isDuplicate = Boolean(doc && (docCounts.get(doc) || 0) > 1);
    return {
      ...row,
      validDoc,
      validName,
      isDuplicate,
      isValid: validDoc && validName,
    };
  });
}

/**
 * Deduplica filas por documento conservando la primera ocurrencia válida.
 */
export function deduplicatePreviewRows(rows) {
  const indexByDoc = new Map();
  const result = [];
  for (const row of rows) {
    const doc = cleanDocumento(row.documento);
    if (!doc) {
      result.push(row);
      continue;
    }
    const existingIndex = indexByDoc.get(doc);
    if (existingIndex === undefined) {
      indexByDoc.set(doc, result.length);
      result.push(row);
    } else if (!isValidNombre(result[existingIndex].nombre) && isValidNombre(row.nombre)) {
      result[existingIndex] = row;
    }
  }
  return result;
}

/**
 * Extrae número de documento (6-12 dígitos) y nombre desde una línea de texto o fila tabulada.
 */
function extractFromSingleLine(rawLine, fichaToIgnore = '') {
  const line = String(rawLine ?? '').replace(/\s+/g, ' ').trim();
  if (!line || line.length < 7) return null;
  if (HEADER_OR_NOISE_REGEX.test(line)) return null;

  if (/^ficha\b/i.test(line) && !DOC_TYPES_REGEX.test(line)) {
    return null;
  }

  const withoutEmails = line.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, ' ');

  let matchedDoc = null;
  let docMatchIndex = -1;
  let docTokenToStrip = '';

  const typedMatch = withoutEmails.match(
    /\b(?:C\.?\s*C\.?|T\.?\s*I\.?|C\.?\s*E\.?|P\.?\s*E\.?\s*P\.?|P\.?\s*P\.?\s*T\.?|P\.?\s*A\.?\s*S\.?|R\.?\s*C\.?|N\.?\s*I\.?\s*T\.?|D\.?\s*N\.?\s*I\.?)\s*[:#.-]?\s*(\d{1,3}(?:[.\s]\d{3}){1,3}|\d{6,12})\b/i
  );

  if (typedMatch) {
    const candidate = cleanDocumento(typedMatch[1]);
    if (isValidDocumento(candidate)) {
      matchedDoc = candidate;
      docMatchIndex = typedMatch.index ?? 0;
      docTokenToStrip = typedMatch[0];
    }
  }

  if (!matchedDoc) {
    const numberMatches = [
      ...withoutEmails.matchAll(/(?<!\d)(\d{1,3}(?:\.\d{3}){1,3}|\d{6,12})(?!\d)/g),
    ];

    for (const m of numberMatches) {
      const candidate = cleanDocumento(m[1]);
      if (!isValidDocumento(candidate)) continue;
      if (fichaToIgnore && candidate === fichaToIgnore && numberMatches.length > 1) continue;
      if (fichaToIgnore && candidate === fichaToIgnore && /\bficha\b/i.test(withoutEmails)) continue;
      matchedDoc = candidate;
      docMatchIndex = m.index ?? 0;
      docTokenToStrip = m[0];
      break;
    }
  }

  if (!matchedDoc) return null;

  let nameCandidate = withoutEmails;
  if (docTokenToStrip && docMatchIndex >= 0) {
    nameCandidate =
      withoutEmails.slice(0, docMatchIndex) +
      ' ' +
      withoutEmails.slice(docMatchIndex + docTokenToStrip.length);
  }

  nameCandidate = nameCandidate
    .replace(DOC_TYPES_REGEX, ' ')
    .replace(SOFIA_STATUS_REGEX, ' ')
    .replace(/\b\d+(?:[.,-]\d+)*\b/g, ' ')
    .replace(/[|;\t,/\\()[\]{}:_"“”'*•·-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!isValidNombre(nameCandidate)) return null;

  return {
    documento: matchedDoc,
    nombre: formatNombre(nameCandidate),
  };
}

/**
 * Parsea un arreglo de líneas de texto (desde PDF, Word o pegado directo) a aprendices detectados.
 * Incluye soporte para filas envueltas en 2 líneas (documento en una línea y nombre en la siguiente).
 */
export function parseTextLinesToApprentices(lines, options = {}) {
  const { fichaToIgnore = '', source = 'pdf', deduplicate = true } = options;
  const cleanedLines = lines
    .map((line) => String(line ?? '').replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const detected = [];

  for (let i = 0; i < cleanedLines.length; i += 1) {
    const current = cleanedLines[i];
    const single = extractFromSingleLine(current, fichaToIgnore);

    if (single) {
      detected.push(createPreviewRow(single.documento, single.nombre, source));
      continue;
    }

    const docOnlyMatch = current.match(/(?<!\d)(\d{6,12})(?!\d)/);
    if (docOnlyMatch && i + 1 < cleanedLines.length) {
      const candidateDoc = cleanDocumento(docOnlyMatch[1]);
      const nextLine = cleanedLines[i + 1];
      const nextHasLongDigits = /\d{6,12}/.test(nextLine);
      if (
        isValidDocumento(candidateDoc) &&
        candidateDoc !== fichaToIgnore &&
        !nextHasLongDigits &&
        !HEADER_OR_NOISE_REGEX.test(nextLine)
      ) {
        const combined = extractFromSingleLine(`${current} ${nextLine}`, fichaToIgnore);
        if (combined) {
          detected.push(createPreviewRow(combined.documento, combined.nombre, source));
          i += 1;
        }
      }
    }
  }

  return deduplicate ? deduplicatePreviewRows(detected) : detected;
}

function normalizeHeaderCell(cell) {
  return String(cell ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const FULL_NAME_HEADER_KEYS = new Set([
  'nombre',
  'nombrecompleto',
  'nombresyapellidos',
  'apellidosynombres',
  'aprendiz',
  'estudiante',
  'nombredelaprendiz',
  'nombreaprendiz',
  'nombrecompletoaprendiz',
  'nombrecompletoaprendices',
  'nombreestudiante',
  'nombredelestudiante',
]);

function detectTableColumns(headerRow) {
  const normalized = headerRow.map(normalizeHeaderCell);

  const docIndex = normalized.findIndex((h) =>
    [
      'documento',
      'numerodocumento',
      'numdocumento',
      'nodocumento',
      'identificacion',
      'numeroidentificacion',
      'cedula',
      'doc',
      'cc',
      'numero',
      'numdoc',
    ].some((key) => h === key || h.includes('documento') || h.includes('identificacion') || h.includes('cedula'))
  );

  const firstNamesIndex = normalized.findIndex((h) => h === 'nombres' || h === 'nombre1');
  const lastNamesIndex = normalized.findIndex((h) => h === 'apellidos' || h === 'apellido');

  const primerNombreIndex = normalized.findIndex((h) => h === 'primernombre');
  const segundoNombreIndex = normalized.findIndex((h) => h === 'segundonombre');
  const primerApellidoIndex = normalized.findIndex((h) => h === 'primerapellido');
  const segundoApellidoIndex = normalized.findIndex((h) => h === 'segundoapellido');

  const hasSplitNameCols =
    firstNamesIndex !== -1 ||
    lastNamesIndex !== -1 ||
    primerNombreIndex !== -1 ||
    primerApellidoIndex !== -1;

  let fullNameIndex = normalized.findIndex((h) => FULL_NAME_HEADER_KEYS.has(h));
  if (fullNameIndex === -1 && !hasSplitNameCols) {
    fullNameIndex = normalized.findIndex(
      (h) =>
        h.includes('nombre') &&
        !h.includes('programa') &&
        !h.includes('centro') &&
        !h.includes('regional') &&
        !h.includes('competencia') &&
        !h.includes('resultado') &&
        !h.includes('evaluacion') &&
        !h.includes('nivel') &&
        !h.includes('primer') &&
        !h.includes('segundo')
    );
  }

  const fichaIndex = normalized.findIndex((h) =>
    ['ficha', 'numeroficha', 'numficha', 'noficha', 'codigoficha', 'fichacaracterizacion'].includes(h)
  );
  const programaIndex = normalized.findIndex((h) =>
    ['programa', 'programaformativo', 'programadeformacion', 'denominacion', 'denominaciondelprograma'].includes(h)
  );

  const hasNameColumns =
    fullNameIndex !== -1 ||
    firstNamesIndex !== -1 ||
    lastNamesIndex !== -1 ||
    primerNombreIndex !== -1 ||
    primerApellidoIndex !== -1;

  if (docIndex === -1 || !hasNameColumns) {
    return null;
  }

  return {
    docIndex,
    fullNameIndex,
    firstNamesIndex,
    lastNamesIndex,
    primerNombreIndex,
    segundoNombreIndex,
    primerApellidoIndex,
    segundoApellidoIndex,
    fichaIndex,
    programaIndex,
  };
}

/**
 * Parsea una matriz 2D de celdas (Excel, CSV, tablas de Word o HTML) detectando encabezados
 * incluso cuando hay filas de metadatos arriba (como en reportes de SOFIA Plus).
 */
export function parseTableRowsToApprentices(rows2d, options = {}) {
  const { fichaToIgnore = '', source = 'table', requireHeaders = false } = options;
  const nonEmptyRows = (rows2d || [])
    .map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []))
    .filter((row) => row.some(Boolean));

  if (nonEmptyRows.length === 0) {
    return {
      rows: [],
      detectedFicha: '',
      detectedPrograma: '',
      totalRawRows: 0,
      duplicatesRemoved: 0,
      usedTableHeaders: false,
    };
  }

  const metadataText = nonEmptyRows
    .slice(0, 20)
    .map((row) => row.filter(Boolean).join(' '))
    .join('\n');

  let detectedFicha = detectFichaFromText(metadataText);
  let detectedPrograma = detectProgramaFromText(metadataText);
  const effectiveIgnoreFicha = fichaToIgnore || detectedFicha;

  // Buscar fila de encabezados dentro de las primeras 25 filas
  let headerRowIndex = -1;
  let columns = null;
  const maxHeaderScan = Math.min(25, nonEmptyRows.length);

  for (let i = 0; i < maxHeaderScan; i += 1) {
    const detectedCols = detectTableColumns(nonEmptyRows[i]);
    if (detectedCols) {
      headerRowIndex = i;
      columns = detectedCols;
      break;
    }
  }

  if (columns && headerRowIndex !== -1) {
    const parsedRows = [];

    for (let i = headerRowIndex + 1; i < nonEmptyRows.length; i += 1) {
      const cells = nonEmptyRows[i];

      // Si dentro del mismo archivo aparece una segunda tabla con otra estructura de columnas
      const maybeSubHeader = detectTableColumns(cells);
      if (
        maybeSubHeader &&
        !isValidDocumento(cleanDocumento(cells[maybeSubHeader.docIndex] ?? ''))
      ) {
        columns = maybeSubHeader;
        continue;
      }

      if (!detectedFicha && columns.fichaIndex !== -1) {
        const fichaCell = String(cells[columns.fichaIndex] ?? '').trim();
        const fichaMatch = fichaCell.match(/\d{5,10}/);
        if (fichaMatch) detectedFicha = fichaMatch[0];
      }

      if (!detectedPrograma && columns.programaIndex !== -1) {
        const programaCell = String(cells[columns.programaIndex] ?? '').trim();
        if (programaCell.length >= 4 && !/^\d+$/.test(programaCell)) {
          detectedPrograma = formatNombre(programaCell);
        }
      }

      const doc = cleanDocumento(cells[columns.docIndex] ?? '');

      let rawName = '';
      if (columns.fullNameIndex !== -1) {
        rawName = cells[columns.fullNameIndex] ?? '';
      } else if (columns.firstNamesIndex !== -1 || columns.lastNamesIndex !== -1) {
        const first = columns.firstNamesIndex !== -1 ? cells[columns.firstNamesIndex] ?? '' : '';
        const last = columns.lastNamesIndex !== -1 ? cells[columns.lastNamesIndex] ?? '' : '';
        rawName = `${first} ${last}`.trim();
      } else {
        rawName = [
          columns.primerNombreIndex !== -1 ? cells[columns.primerNombreIndex] : '',
          columns.segundoNombreIndex !== -1 ? cells[columns.segundoNombreIndex] : '',
          columns.primerApellidoIndex !== -1 ? cells[columns.primerApellidoIndex] : '',
          columns.segundoApellidoIndex !== -1 ? cells[columns.segundoApellidoIndex] : '',
        ]
          .filter(Boolean)
          .join(' ');
      }

      const nombre = formatNombre(rawName);
      if (isValidDocumento(doc) && isValidNombre(nombre)) {
        parsedRows.push(createPreviewRow(doc, nombre, source));
      } else if ((doc && doc.length >= 6) || (nombre && nombre.length >= 3)) {
        // Solo conservar filas parcialmente válidas si no parecen filas de totales/pie de página
        const joined = cells.join(' ');
        if (
          !HEADER_OR_NOISE_REGEX.test(joined) &&
          !/^total\b/i.test(joined) &&
          !/^resumen\b/i.test(joined)
        ) {
          parsedRows.push(createPreviewRow(doc, nombre, source));
        }
      }
    }

    if (parsedRows.length > 0) {
      const dedupedRows = deduplicatePreviewRows(parsedRows);
      return {
        rows: dedupedRows,
        detectedFicha,
        detectedPrograma,
        totalRawRows: parsedRows.length,
        duplicatesRemoved: parsedRows.length - dedupedRows.length,
        usedTableHeaders: true,
      };
    }
  }

  if (requireHeaders) {
    return {
      rows: [],
      detectedFicha,
      detectedPrograma,
      totalRawRows: 0,
      duplicatesRemoved: 0,
      usedTableHeaders: false,
    };
  }

  // Respaldo: extracción línea por línea cuando la tabla no tiene encabezados estándar
  const lines = nonEmptyRows.map((row) => row.filter(Boolean).join(' '));
  const rawFallbackRows = parseTextLinesToApprentices(lines, {
    fichaToIgnore: effectiveIgnoreFicha,
    source,
    deduplicate: false,
  });
  const dedupedRows = deduplicatePreviewRows(rawFallbackRows);
  return {
    rows: dedupedRows,
    detectedFicha,
    detectedPrograma,
    totalRawRows: rawFallbackRows.length,
    duplicatesRemoved: rawFallbackRows.length - dedupedRows.length,
    usedTableHeaders: false,
  };
}

/**
 * Detecta un posible número de ficha dentro del texto completo de un documento.
 */
export function detectFichaFromText(fullText) {
  const match = String(fullText ?? '').match(
    /(?:ficha(?:\s+de\s+caracterizaci[oó]n)?|c[oó]digo\s+de\s+ficha)\s*[:#-]?\s*(\d{5,10})/i
  );
  return match ? match[1] : '';
}

/**
 * Detecta el nombre del Programa Formativo desde encabezados típicos de SOFIA Plus.
 */
export function detectProgramaFromText(fullText) {
  const lines = String(fullText ?? '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  for (const line of lines) {
    const match = line.match(
      /^(?:programa\s+de\s+formaci[oó]n|denominaci[oó]n(?:\s+del\s+programa)?|programa\s+formativo|nombre\s+del\s+programa)\s*[:#-]\s*(.+)$/i
    );
    if (match && match[1]) {
      const cleaned = match[1]
        .replace(/^\d{4,10}\s*[-–:]\s*/, '')
        .replace(/\s+(?:versión|version|ficha|estado)\b.*$/i, '')
        .trim();
      if (cleaned.length >= 4 && !/^\d+$/.test(cleaned)) {
        return formatNombre(cleaned);
      }
    }
  }

  return '';
}
