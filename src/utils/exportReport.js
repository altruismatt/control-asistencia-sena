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
  centroNombre,
  numeroFicha,
  programaFormativo,
  fecha,
  aprendices,
  attendanceMap,
  excusasMap = {},
}) {
  return aprendices.map((aprendiz) => {
    const record = attendanceMap[aprendiz.id];
    const excusa = excusasMap[aprendiz.id];
    return {
      'Centro de Formación': centroNombre || 'Sin centro',
      Ficha: numeroFicha || aprendiz.numero_ficha || '',
      'Programa Formativo': programaFormativo || aprendiz.programa_formativo || 'Sin definir',
      Fecha: fecha,
      Documento: aprendiz.documento,
      Nombre: aprendiz.nombre,
      Estado: record?.estado || 'Pendiente',
      Hora: record?.hora_registro ? formatTimeDisplay(record.hora_registro) : '—',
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
        'Centro de Formación',
        'Ficha',
        'Programa Formativo',
        'Fecha',
        'Documento',
        'Nombre',
        'Estado',
        'Hora',
        'Excusa',
        'Motivo Excusa',
      ],
      ['', emptyMessage, '', '', '', '', '', '', '', '', ''],
    ]);
    emptySheet['!cols'] = [
      { wch: 6 },
      { wch: 36 },
      { wch: 14 },
      { wch: 36 },
      { wch: 14 },
      { wch: 16 },
      { wch: 32 },
      { wch: 16 },
      { wch: 14 },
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
    { wch: 32 }, // Centro de Formación
    { wch: 14 }, // Ficha
    { wch: 38 }, // Programa Formativo
    { wch: 14 }, // Fecha
    { wch: 16 }, // Documento
    { wch: 32 }, // Nombre
    { wch: 16 }, // Estado
    { wch: 14 }, // Hora
    { wch: 15 }, // Excusa
    { wch: 40 }, // Motivo Excusa
  ];
  // Activar AutoFilter en el rango de la tabla para filtrar fácilmente en Excel
  worksheet['!autofilter'] = {
    ref: `A1:K${numbered.length + 1}`,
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
  const pctAsistencia = total > 0 ? `${Math.round(((asistieron + tarde) / total) * 100)}%` : '0%';

  const summarySheet = XLSX.utils.aoa_to_sheet([
    ['Reporte de Asistencia - SENA', ''],
    ['Centro de Formación', params.centroNombre || 'Sin centro'],
    ['Ficha', params.numeroFicha || ''],
    ['Programa Formativo', params.programaFormativo || 'Sin definir'],
    ['Fecha', params.fecha],
    ['', ''],
    ['Indicador', 'Cantidad'],
    ['Total aprendices', total],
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
    'Centro de Formación',
    'Ficha',
    'Programa Formativo',
    'Fecha',
    'Documento',
    'Nombre',
    'Estado',
    'Hora',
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
