import { formatTimeDisplay } from '../utils/dateUtils.js';

function sanitizeFilenamePart(value) {
  return String(value ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Construye las filas normalizadas para exportación Excel o CSV.
 */
export function buildReportRows({
  sedeNombre = 'Sin sede',
  numeroFicha,
  programaFormativo,
  fecha,
  aprendices,
  attendanceMap,
  excusasMap = {},
  porteriaMap = {},
}) {
  return aprendices.map((aprendiz) => {
    const record = attendanceMap[aprendiz.id];
    const excusa = excusasMap[aprendiz.id];
    const porteria = porteriaMap[aprendiz.id];
    return {
      Sede: sedeNombre || 'Sin sede',
      Ficha: numeroFicha || aprendiz.numero_ficha || '',
      'Programa Formativo': programaFormativo || aprendiz.programa_formativo || 'Sin definir',
      Fecha: fecha,
      Documento: aprendiz.documento,
      Nombre: aprendiz.nombre,
      Estado: record?.estado || 'Pendiente',
      Hora: record?.hora_registro ? formatTimeDisplay(record.hora_registro) : '—',
      'Ingreso Portería': porteria?.hora_ingreso
        ? formatTimeDisplay(porteria.hora_ingreso)
        : 'Sin ingreso',
      Excusa: excusa?.estado || 'Sin excusa',
      'Motivo Excusa': excusa?.motivo || '—',
    };
  });
}

/**
 * Filtra únicamente los aprendices con Falta o Llegada tarde.
 */
export function filterNovedadesRows(reportRows) {
  return reportRows.filter(
    (row) => row.Estado === 'Falta' || row.Estado === 'Llegada tarde'
  );
}

function buildNumberedTableSheet(XLSX, rows, emptyMessage) {
  if (rows.length === 0) {
    const emptySheet = XLSX.utils.aoa_to_sheet([
      [
        '#',
        'Sede',
        'Ficha',
        'Programa Formativo',
        'Fecha',
        'Documento',
        'Nombre',
        'Estado',
        'Hora',
        'Ingreso Portería',
        'Excusa',
        'Motivo Excusa',
      ],
      ['', emptyMessage, '', '', '', '', '', '', '', '', '', ''],
    ]);
    emptySheet['!cols'] = [
      { wch: 6 },
      { wch: 16 },
      { wch: 14 },
      { wch: 36 },
      { wch: 14 },
      { wch: 16 },
      { wch: 32 },
      { wch: 16 },
      { wch: 14 },
      { wch: 18 },
      { wch: 15 },
      { wch: 40 },
    ];
    return emptySheet;
  }

  const numbered = rows.map((row, index) => ({
    '#': index + 1,
    ...row,
  }));

  const worksheet = XLSX.utils.json_to_sheet(numbered);
  worksheet['!cols'] = [
    { wch: 6 },  // #
    { wch: 16 }, // Sede
    { wch: 14 }, // Ficha
    { wch: 38 }, // Programa Formativo
    { wch: 14 }, // Fecha
    { wch: 16 }, // Documento
    { wch: 32 }, // Nombre
    { wch: 16 }, // Estado
    { wch: 14 }, // Hora
    { wch: 18 }, // Ingreso Portería
    { wch: 15 }, // Excusa
    { wch: 40 }, // Motivo Excusa
  ];
  // Activar AutoFilter en el rango de la tabla para filtrar fácilmente en Excel
  worksheet['!autofilter'] = {
    ref: `A1:L${numbered.length + 1}`,
  };
  return worksheet;
}

/**
 * Construye el libro Excel (.xlsx) con soporte para reporte completo (3 hojas)
 * o reporte exclusivo de faltas y llegadas tarde.
 */
export async function buildAsistenciaWorkbook(params, options = {}) {
  const { onlyNovedades = false } = options;
  const XLSX = await import('xlsx');
  const reportRows = buildReportRows(params);
  const novedadesRows = filterNovedadesRows(reportRows);

  const workbook = XLSX.utils.book_new();

  if (onlyNovedades) {
    if (novedadesRows.length === 0) {
      return { XLSX, workbook: null, novedadesCount: 0, fileName: '' };
    }
    const sheet = buildNumberedTableSheet(
      XLSX,
      novedadesRows,
      'No hay faltas ni llegadas tarde registradas.'
    );
    XLSX.utils.book_append_sheet(workbook, sheet, 'Faltas y Tarde');
    const fileName = `Faltas_y_Tarde_Ficha_${sanitizeFilenamePart(params.numeroFicha) || 'SENA'}_${params.fecha}.xlsx`;
    return { XLSX, workbook, novedadesCount: novedadesRows.length, fileName };
  }

  // Hoja 1: Tabla completa del día
  const fullSheet = buildNumberedTableSheet(
    XLSX,
    reportRows,
    'No hay aprendices registrados en esta ficha.'
  );
  XLSX.utils.book_append_sheet(workbook, fullSheet, 'Asistencia del Día');

  // Hoja 2: Tabla filtrada con Faltas y Llegadas tarde
  const novedadesSheet = buildNumberedTableSheet(
    XLSX,
    novedadesRows,
    'Sin faltas ni llegadas tarde registradas en esta fecha.'
  );
  XLSX.utils.book_append_sheet(workbook, novedadesSheet, 'Faltas y Tarde');

  // Hoja 3: Resumen del día
  const total = reportRows.length;
  const asistieron = reportRows.filter((r) => r.Estado === 'Asistió').length;
  const tarde = reportRows.filter((r) => r.Estado === 'Llegada tarde').length;
  const faltas = reportRows.filter((r) => r.Estado === 'Falta').length;
  const pendientes = reportRows.filter((r) => r.Estado === 'Pendiente').length;
  const ingresosPorteria = reportRows.filter((r) => r['Ingreso Portería'] !== 'Sin ingreso').length;
  const pctAsistencia = total > 0 ? `${Math.round(((asistieron + tarde) / total) * 100)}%` : '0%';

  const summarySheet = XLSX.utils.aoa_to_sheet([
    ['Reporte de Asistencia - SENA', ''],
    ['Sede', params.sedeNombre || 'Sin sede'],
    ['Ficha', params.numeroFicha || ''],
    ['Programa Formativo', params.programaFormativo || 'Sin definir'],
    ['Fecha', params.fecha],
    ['', ''],
    ['Indicador', 'Cantidad'],
    ['Total aprendices', total],
    ['Ingresaron por portería', ingresosPorteria],
    ['Asistieron', asistieron],
    ['Llegada tarde', tarde],
    ['Faltas', faltas],
    ['Novedades (Faltas + Tarde)', novedadesRows.length],
    ['Pendientes por marcar', pendientes],
    ['Asistencia (Asistió + Tarde)', pctAsistencia],
  ]);
  summarySheet['!cols'] = [{ wch: 30 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumen');

  const fileName = `Asistencia_Ficha_${sanitizeFilenamePart(params.numeroFicha) || 'SENA'}_${params.fecha}.xlsx`;
  return { XLSX, workbook, novedadesCount: novedadesRows.length, fileName };
}

/**
 * Descarga el reporte de asistencia del día en formato Excel (.xlsx).
 */
export async function exportAsistenciaXlsx(params, options = {}) {
  const { XLSX, workbook, fileName } = await buildAsistenciaWorkbook(params, options);
  if (!workbook) {
    throw new Error('No hay faltas ni llegadas tarde registradas para exportar en esta fecha.');
  }
  XLSX.writeFile(workbook, fileName);
  return fileName;
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Descarga el reporte de asistencia del día en formato CSV (UTF-8 con BOM para Excel).
 */
export function exportAsistenciaCsv(params, options = {}) {
  const { onlyNovedades = false } = options;
  const allRows = buildReportRows(params);
  const reportRows = onlyNovedades ? filterNovedadesRows(allRows) : allRows;

  if (onlyNovedades && reportRows.length === 0) {
    throw new Error('No hay faltas ni llegadas tarde registradas para exportar en esta fecha.');
  }

  const headers = [
    'Sede',
    'Ficha',
    'Programa Formativo',
    'Fecha',
    'Documento',
    'Nombre',
    'Estado',
    'Hora',
    'Ingreso Portería',
    'Excusa',
    'Motivo Excusa',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...reportRows.map((row) => headers.map((header) => escapeCsvCell(row[header])).join(';')),
  ];

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const prefix = onlyNovedades ? 'Faltas_y_Tarde' : 'Asistencia';
  const fileName = `${prefix}_Ficha_${sanitizeFilenamePart(params.numeroFicha) || 'SENA'}_${params.fecha}.csv`;
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return fileName;
}

/**
 * Construye las filas normalizadas para el reporte de Portería ordenadas por Ficha y Hora.
 */
export function buildPorteriaReportRows(registros = []) {
  const sorted = [...registros].sort((a, b) => {
    const fichaCmp = String(a.numero_ficha ?? '').localeCompare(
      String(b.numero_ficha ?? ''),
      'es',
      { numeric: true }
    );
    if (fichaCmp !== 0) return fichaCmp;
    return String(a.hora_ingreso ?? '').localeCompare(String(b.hora_ingreso ?? ''));
  });

  return sorted.map((item) => ({
    Ficha: item.numero_ficha || 'Sin ficha',
    'Programa Formativo': item.programa_formativo || 'Sin definir',
    'Sede / Portería': item.punto_acceso || 'Portería SENA',
    Fecha: item.fecha || '',
    Documento: item.documento || '',
    Nombre: item.nombre || '',
    'Hora de Ingreso': item.hora_ingreso ? formatTimeDisplay(item.hora_ingreso) : '—',
  }));
}

/**
 * Construye el libro Excel (.xlsx) del Reporte de Portería con:
 * - Hoja 1: Ingresos Portería (agrupados y ordenados por Ficha)
 * - Hoja 2: Resumen por Ficha (totales por ficha)
 */
export async function buildPorteriaWorkbook({
  fecha,
  registros = [],
  fichaLabel = '',
  puntoAccesoLabel = '',
}) {
  const XLSX = await import('xlsx');
  const rows = buildPorteriaReportRows(registros);
  const workbook = XLSX.utils.book_new();

  if (rows.length === 0) {
    const emptySheet = XLSX.utils.aoa_to_sheet([
      ['#', 'Ficha', 'Programa Formativo', 'Sede / Portería', 'Fecha', 'Documento', 'Nombre', 'Hora de Ingreso'],
      ['', 'No hay ingresos registrados en portería para los filtros seleccionados.', '', '', '', '', '', ''],
    ]);
    emptySheet['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 36 },
      { wch: 22 },
      { wch: 14 },
      { wch: 16 },
      { wch: 32 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(workbook, emptySheet, 'Ingresos Portería');
  } else {
    const numbered = rows.map((row, idx) => ({ '#': idx + 1, ...row }));
    const mainSheet = XLSX.utils.json_to_sheet(numbered);
    mainSheet['!cols'] = [
      { wch: 6 },  // #
      { wch: 14 }, // Ficha
      { wch: 38 }, // Programa Formativo
      { wch: 22 }, // Sede / Portería
      { wch: 14 }, // Fecha
      { wch: 16 }, // Documento
      { wch: 32 }, // Nombre
      { wch: 16 }, // Hora de Ingreso
    ];
    mainSheet['!autofilter'] = { ref: `A1:H${numbered.length + 1}` };
    XLSX.utils.book_append_sheet(workbook, mainSheet, 'Ingresos Portería');
  }

  // Hoja 2: Resumen por Ficha
  const groupMap = new Map();
  for (const item of registros) {
    const fichaKey = item.numero_ficha || 'Sin ficha';
    const existing = groupMap.get(fichaKey);
    const horaRaw = String(item.hora_ingreso ?? '');
    if (existing) {
      existing.total += 1;
      if (horaRaw && (!existing.primera || horaRaw < existing.primera)) existing.primera = horaRaw;
      if (horaRaw && (!existing.ultima || horaRaw > existing.ultima)) existing.ultima = horaRaw;
      if (!existing.programa && item.programa_formativo) existing.programa = item.programa_formativo;
    } else {
      groupMap.set(fichaKey, {
        ficha: fichaKey,
        programa: item.programa_formativo || 'Sin definir',
        total: 1,
        primera: horaRaw,
        ultima: horaRaw,
      });
    }
  }

  const summaryRows = Array.from(groupMap.values())
    .sort((a, b) => a.ficha.localeCompare(b.ficha, 'es', { numeric: true }))
    .map((g, idx) => ({
      '#': idx + 1,
      Ficha: g.ficha,
      'Programa Formativo': g.programa,
      'Ingresos en Portería': g.total,
      'Primer Ingreso': g.primera ? formatTimeDisplay(g.primera) : '—',
      'Último Ingreso': g.ultima ? formatTimeDisplay(g.ultima) : '—',
    }));

  const summarySheet =
    summaryRows.length > 0
      ? XLSX.utils.json_to_sheet(summaryRows)
      : XLSX.utils.aoa_to_sheet([
          ['Reporte de Portería - SENA', ''],
          ['Fecha', fecha || ''],
          ['Total ingresos', 0],
        ]);
  summarySheet['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 38 },
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumen por Ficha');

  const suffixFicha = fichaLabel ? `_Ficha_${sanitizeFilenamePart(fichaLabel)}` : '';
  const suffixPunto = puntoAccesoLabel ? `_${sanitizeFilenamePart(puntoAccesoLabel)}` : '';
  const fileName = `Reporte_Porteria${suffixFicha}${suffixPunto}_${fecha || 'SENA'}.xlsx`;
  return { XLSX, workbook, fileName };
}

/**
 * Descarga el Reporte de Portería en formato Excel (.xlsx).
 */
export async function exportPorteriaXlsx(params) {
  const { XLSX, workbook, fileName } = await buildPorteriaWorkbook(params);
  XLSX.writeFile(workbook, fileName);
  return fileName;
}

/**
 * Descarga el Reporte de Portería en formato CSV (UTF-8 con BOM).
 */
export function exportPorteriaCsv({ fecha, registros = [], fichaLabel = '', puntoAccesoLabel = '' }) {
  const rows = buildPorteriaReportRows(registros);
  const headers = [
    'Ficha',
    'Programa Formativo',
    'Sede / Portería',
    'Fecha',
    'Documento',
    'Nombre',
    'Hora de Ingreso',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map((row) => headers.map((header) => escapeCsvCell(row[header])).join(';')),
  ];

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const suffixFicha = fichaLabel ? `_Ficha_${sanitizeFilenamePart(fichaLabel)}` : '';
  const suffixPunto = puntoAccesoLabel ? `_${sanitizeFilenamePart(puntoAccesoLabel)}` : '';
  const fileName = `Reporte_Porteria${suffixFicha}${suffixPunto}_${fecha || 'SENA'}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return fileName;
}

/**
 * Construye filas normalizadas para el reporte de Permisos de Salida.
 */
export function buildPermisosSalidaRows(permisos = []) {
  return permisos.map((p) => ({
    Fecha: p.fecha || '',
    Ficha: p.numero_ficha || 'Sin ficha',
    'Programa Formativo': p.programa_formativo || 'Sin definir',
    Documento: p.documento || '',
    Aprendiz: p.nombre || '',
    'Hora Autorizada': p.hora_salida_autorizada ? formatTimeDisplay(p.hora_salida_autorizada) : '—',
    Motivo: p.motivo || '',
    Estado: p.estado || 'Pendiente',
    'Autorizado por': p.autorizado_por || '—',
    'Hora Salida Portería': p.hora_salida_real ? formatTimeDisplay(p.hora_salida_real) : 'Sin registrar',
    'Portería Salida': p.punto_salida || '—',
    Observación: p.observacion_admin || '—',
  }));
}

/**
 * Descarga el reporte de Permisos de Salida en formato Excel (.xlsx).
 */
export async function exportPermisosSalidaXlsx({ permisos = [], fecha = '' }) {
  const XLSX = await import('xlsx');
  const rows = buildPermisosSalidaRows(permisos);
  const numbered = rows.map((row, idx) => ({ '#': idx + 1, ...row }));
  const workbook = XLSX.utils.book_new();
  const sheet =
    numbered.length > 0
      ? XLSX.utils.json_to_sheet(numbered)
      : XLSX.utils.aoa_to_sheet([['No hay permisos de salida para exportar.']]);

  sheet['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 14 },
    { wch: 34 },
    { wch: 16 },
    { wch: 30 },
    { wch: 16 },
    { wch: 36 },
    { wch: 14 },
    { wch: 26 },
    { wch: 20 },
    { wch: 20 },
    { wch: 28 },
  ];
  if (numbered.length > 0) {
    sheet['!autofilter'] = { ref: `A1:M${numbered.length + 1}` };
  }
  XLSX.utils.book_append_sheet(workbook, sheet, 'Permisos de Salida');

  const fileName = `Permisos_Salida_${fecha || 'Todos'}.xlsx`;
  XLSX.writeFile(workbook, fileName);
  return fileName;
}

/**
 * Descarga el reporte de Permisos de Salida en formato CSV (UTF-8 con BOM).
 */
export function exportPermisosSalidaCsv({ permisos = [], fecha = '' }) {
  const rows = buildPermisosSalidaRows(permisos);
  const headers = [
    'Fecha',
    'Ficha',
    'Programa Formativo',
    'Documento',
    'Aprendiz',
    'Hora Autorizada',
    'Motivo',
    'Estado',
    'Autorizado por',
    'Hora Salida Portería',
    'Portería Salida',
    'Observación',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map((row) => headers.map((header) => escapeCsvCell(row[header])).join(';')),
  ];

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const fileName = `Permisos_Salida_${fecha || 'Todos'}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return fileName;
}
