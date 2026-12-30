import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  cleanDocumento,
  deduplicatePreviewRows,
  detectFichaFromText,
  detectProgramaFromText,
  evaluatePreviewRows,
  formatNombre,
  parseTableRowsToApprentices,
  parseTextLinesToApprentices,
} from '../apprenticeParser.js';
import {
  parseCsvTextDetailed,
  parseCsvTextToApprentices,
  parsePlainTextDetailed,
} from '../csvParser.js';
import { formatTimeDisplay, normalizeSearchText } from '../dateUtils.js';
import {
  buildAsistenciaWorkbook,
  buildPorteriaWorkbook,
  buildReportRows,
  filterNovedadesRows,
} from '../exportReport.js';
import { reconstructLinesFromPdfItems } from '../pdfParser.js';
import { extractApprenticesFromWorkbookArrayBuffer } from '../spreadsheetParser.js';
import { parseWordXmlToApprentices } from '../wordParser.js';

describe('apprenticeParser', () => {
  it('detecta aprendices, ficha y programa formativo en líneas estilo SOFIA Plus', () => {
    const lines = [
      'SERVICIO NACIONAL DE APRENDIZAJE SENA',
      'REPORTE DE APRENDICES',
      'Programa de Formación: 228118 - ANÁLISIS Y DESARROLLO DE SOFTWARE',
      'Ficha de Caracterización: 2847192',
      'TIPO DOCUMENTO NÚMERO NOMBRES APELLIDOS ESTADO',
      '1 CC 1002345678 JUAN CARLOS PEREZ GOMEZ juan@soy.sena.edu.co 3104445566 EN FORMACION',
      '2 T.I. 1.098.765.432 MARIA JOSE RODRIGUEZ DE LA CRUZ EN FORMACIÓN',
      '3 CE 80123456 ANDRES FELIPE NIÑO RETIRO VOLUNTARIO',
      'Página 1 de 2',
    ];

    const fullText = lines.join('\n');
    const detectedFicha = detectFichaFromText(fullText);
    const detectedPrograma = detectProgramaFromText(fullText);
    expect(detectedFicha).toBe('2847192');
    expect(detectedPrograma).toBe('Análisis y Desarrollo de Software');

    const rows = parseTextLinesToApprentices(lines, { fichaToIgnore: detectedFicha });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      documento: '1002345678',
      nombre: 'Juan Carlos Perez Gomez',
    });
    expect(rows[1]).toMatchObject({
      documento: '1098765432',
      nombre: 'Maria Jose Rodriguez de la Cruz',
    });
    expect(rows[2]).toMatchObject({
      documento: '80123456',
      nombre: 'Andres Felipe Niño',
    });
  });

  it('soporta registros divididos en dos líneas consecutivas', () => {
    const lines = ['CC 1020304050', 'LAURA VALENTINA ROJAS'];
    const rows = parseTextLinesToApprentices(lines);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      documento: '1020304050',
      nombre: 'Laura Valentina Rojas',
    });
  });

  it('evalúa validez y deduplica documentos repetidos', () => {
    const raw = [
      { tempId: '1', documento: '12345', nombre: 'Corto' },
      { tempId: '2', documento: '1002345678', nombre: 'Ana Gómez' },
      { tempId: '3', documento: '1002345678', nombre: 'Ana Gómez Duplicada' },
    ];
    const evaluated = evaluatePreviewRows(raw);
    expect(evaluated[0].isValid).toBe(false);
    expect(evaluated[1].isValid).toBe(true);
    expect(evaluated[1].isDuplicate).toBe(true);
    expect(evaluated[2].isDuplicate).toBe(true);

    const deduped = deduplicatePreviewRows(raw);
    expect(deduped).toHaveLength(2);
    expect(cleanDocumento('1.002.345.678')).toBe('1002345678');
    expect(formatNombre('ANA DE LA TORRE')).toBe('Ana de la Torre');
  });

  it('parsea tablas con metadatos arriba y columnas separadas de nombres y apellidos', () => {
    const matrix = [
      ['SERVICIO NACIONAL DE APRENDIZAJE SENA'],
      ['Ficha de Caracterización: 3001122'],
      ['Programa de Formación: Sistemas Teleinformáticos'],
      [],
      ['Tipo Doc', 'Número de Documento', 'Primer Nombre', 'Segundo Nombre', 'Primer Apellido', 'Segundo Apellido'],
      ['CC', '1004445566', 'LUIS', 'FERNANDO', 'GOMEZ', 'DIAZ'],
      ['TI', '1099887766', 'VALERIA', '', 'ROJAS', 'MENDEZ'],
    ];

    const parsed = parseTableRowsToApprentices(matrix);
    expect(parsed.detectedFicha).toBe('3001122');
    expect(parsed.detectedPrograma).toBe('Sistemas Teleinformáticos');
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({
      documento: '1004445566',
      nombre: 'Luis Fernando Gomez Diaz',
    });
    expect(parsed.rows[1]).toMatchObject({
      documento: '1099887766',
      nombre: 'Valeria Rojas Mendez',
    });
  });
});

describe('csvParser, spreadsheetParser y wordParser', () => {
  it('parsea CSV con encabezados separados por punto y coma', () => {
    const csv = [
      'Documento;Nombres;Apellidos',
      '1005556677;CARLOS ANDRES;MARTINEZ',
      '1008889900;SOFIA;CASTRO LOPEZ',
    ].join('\n');

    const rows = parseCsvTextToApprentices(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      documento: '1005556677',
      nombre: 'Carlos Andres Martinez',
    });
    expect(rows[1]).toMatchObject({
      documento: '1008889900',
      nombre: 'Sofia Castro Lopez',
    });
  });

  it('extrae aprendices, ficha y programa desde un libro Excel (.xlsx)', async () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Ficha: 2991100'],
      ['Programa de Formación: Gestión Administrativa'],
      ['Documento', 'Nombre Completo'],
      ['1001112233', 'CAMILA ANDREA TORRES'],
      ['1007778899', 'MATEO SILVA RUIZ'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Aprendices');
    const arrayBuffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });

    const result = await extractApprenticesFromWorkbookArrayBuffer(arrayBuffer);
    expect(result.detectedFicha).toBe('2991100');
    expect(result.detectedPrograma).toBe('Gestión Administrativa');
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      documento: '1001112233',
      nombre: 'Camila Andrea Torres',
    });
  });

  it('extrae aprendices desde tablas XML de Word (.docx)', () => {
    const fakeWordXml = `
      <w:document>
        <w:body>
          <w:p><w:r><w:t>Ficha: 2876543</w:t></w:r></w:p>
          <w:p><w:r><w:t>Programa Formativo: Electricidad Industrial</w:t></w:r></w:p>
          <w:tbl>
            <w:tr>
              <w:tc><w:p><w:r><w:t>Documento</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Nombre</w:t></w:r></w:p></w:tc>
            </w:tr>
            <w:tr>
              <w:tc><w:p><w:r><w:t>1012345678</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>DANIELA MORALES</w:t></w:r></w:p></w:tc>
            </w:tr>
          </w:tbl>
        </w:body>
      </w:document>
    `;

    const result = parseWordXmlToApprentices(fakeWordXml);
    expect(result.detectedFicha).toBe('2876543');
    expect(result.detectedPrograma).toBe('Electricidad Industrial');
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      documento: '1012345678',
      nombre: 'Daniela Morales',
    });
  });

  it('deduplica automáticamente reportes de competencias donde cada aprendiz se repite decenas de veces y detecta Ficha/Programa en columnas', () => {
    const csv = [
      'Ficha,Programa,Documento,Nombre del Aprendiz,Competencia / Evaluación,Resultado de Aprendizaje,Estado',
      '3169143,GESTIÓN LOGÍSTICA,1010096597,JHAN CARLOS HERNANDEZ AGUDELO,"1 - PROMOVER LA INTERACCIÓN",45527 - COMUNICACIÓN,POR EVALUAR',
      '3169143,GESTIÓN LOGÍSTICA,1010096597,JHAN CARLOS HERNANDEZ AGUDELO,"1 - PROMOVER LA INTERACCIÓN",45528 - OPORTUNIDADES,POR EVALUAR',
      '3169143,GESTIÓN LOGÍSTICA,1114058255,PAULA ANDREA MORALES CORREA,"1 - PROMOVER LA INTERACCIÓN",45527 - COMUNICACIÓN,POR EVALUAR',
      '3169143,GESTIÓN LOGÍSTICA,1114058255,PAULA ANDREA MORALES CORREA,"2 - ETAPA PRACTICA",45511 - PRACTICA,POR EVALUAR',
      '3169143,GESTIÓN LOGÍSTICA,1026571928,ANDRES FELIPE TRIVIÑO CARMONA,"2 - ETAPA PRACTICA",45511 - PRACTICA,POR EVALUAR',
      'Documento,Nombre del Aprendiz,Competencias Pendientes,Evaluaciones por Calificar,Nivel de Alerta',
      '1010096597,JHAN CARLOS HERNANDEZ AGUDELO,21,90,CRÍTICO (>3)',
      '1114058255,PAULA ANDREA MORALES CORREA,20,87,CRÍTICO (>3)',
      '1108253791,DANIEL STIVEN HINCAPIE TABAREZ,1,1,PENDIENTE',
    ].join('\n');

    const detailed = parseCsvTextDetailed(csv);
    expect(detailed.detectedFicha).toBe('3169143');
    expect(detailed.detectedPrograma).toBe('Gestión Logística');
    expect(detailed.totalRawRows).toBe(8);
    expect(detailed.duplicatesRemoved).toBe(4);
    expect(detailed.rows).toHaveLength(4);
    expect(detailed.rows.map((r) => r.documento)).toEqual([
      '1010096597',
      '1114058255',
      '1026571928',
      '1108253791',
    ]);
    expect(detailed.rows[0].nombre).toBe('Jhan Carlos Hernandez Agudelo');

    const pasted = parsePlainTextDetailed(csv);
    expect(pasted.rows).toHaveLength(4);
    expect(pasted.duplicatesRemoved).toBe(4);
  });

  it('deduplica aprendices repetidos entre varias hojas de un libro Excel', async () => {
    const sheet1 = XLSX.utils.aoa_to_sheet([
      ['Ficha', 'Programa', 'Documento', 'Nombre del Aprendiz', 'Estado'],
      ['3169143', 'GESTIÓN LOGÍSTICA', '1010096597', 'JHAN CARLOS HERNANDEZ AGUDELO', 'POR EVALUAR'],
      ['3169143', 'GESTIÓN LOGÍSTICA', '1010096597', 'JHAN CARLOS HERNANDEZ AGUDELO', 'POR EVALUAR'],
    ]);
    const sheet2 = XLSX.utils.aoa_to_sheet([
      ['Documento', 'Nombre del Aprendiz', 'Nivel de Alerta'],
      ['1010096597', 'JHAN CARLOS HERNANDEZ AGUDELO', 'CRÍTICO (>3)'],
      ['1116073324', 'MARIA JOSE VELASQUEZ MORENO', 'PENDIENTE'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet1, 'Evaluaciones');
    XLSX.utils.book_append_sheet(wb, sheet2, 'Alertas');
    const arrayBuffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });

    const result = await extractApprenticesFromWorkbookArrayBuffer(arrayBuffer);
    expect(result.detectedFicha).toBe('3169143');
    expect(result.detectedPrograma).toBe('Gestión Logística');
    expect(result.rows).toHaveLength(2);
    expect(result.duplicatesRemoved).toBe(2);
  });
});

describe('pdfParser reconstructLinesFromPdfItems', () => {
  it('agrupa y ordena elementos PDF por coordenada Y descendente y X ascendente', () => {
    const items = [
      { str: 'PEREZ', transform: [1, 0, 0, 1, 200, 700], width: 40 },
      { str: '1002345678', transform: [1, 0, 0, 1, 80, 700], width: 65 },
      { str: 'JUAN', transform: [1, 0, 0, 1, 160, 700.5], width: 32 },
      { str: '1009998877', transform: [1, 0, 0, 1, 80, 680], width: 65 },
      { str: 'ANA GOMEZ', transform: [1, 0, 0, 1, 160, 680], width: 70 },
    ];

    const lines = reconstructLinesFromPdfItems(items);
    expect(lines).toEqual(['1002345678\tJUAN PEREZ', '1009998877\tANA GOMEZ']);
  });
});

describe('dateUtils & exportReport', () => {
  it('formatea horas y normaliza búsqueda sin tildes', () => {
    expect(formatTimeDisplay('07:05:12')).toBe('7:05 a. m.');
    expect(formatTimeDisplay('14:30:00')).toBe('2:30 p. m.');
    expect(normalizeSearchText('José Ángel Ñoño')).toBe('jose angel nono');
  });

  it('genera libro Excel completo con hoja de Faltas y Tarde y reporte exclusivo de novedades', async () => {
    const params = {
      sedeNombre: 'Occidente',
      numeroFicha: '2847192',
      programaFormativo: 'Análisis y Desarrollo de Software',
      fecha: '2026-12-10',
      aprendices: [
        { id: 1, documento: '1002345678', nombre: 'Juan Perez', numero_ficha: '2847192' },
        { id: 2, documento: '1009998877', nombre: 'Ana Gomez', numero_ficha: '2847192' },
        { id: 3, documento: '1005554433', nombre: 'Luis Diaz', numero_ficha: '2847192' },
      ],
      attendanceMap: {
        1: { estado: 'Asistió', hora_registro: '07:12:00' },
        2: { estado: 'Falta', hora_registro: '07:20:00' },
        3: { estado: 'Llegada tarde', hora_registro: '07:35:00' },
      },
      excusasMap: {
        2: { estado: 'Pendiente', motivo: 'Cita médica EPS' },
      },
      porteriaMap: {
        1: { hora_ingreso: '06:58:00', punto_acceso: 'Portería Principal' },
      },
    };

    const rows = buildReportRows(params);
    expect(filterNovedadesRows(rows)).toHaveLength(2);
    expect(rows[0].Sede).toBe('Occidente');
    expect(rows[0]['Ingreso Portería']).toBe('6:58 a. m.');
    expect(rows[1]['Ingreso Portería']).toBe('Sin ingreso');

    const fullWbResult = await buildAsistenciaWorkbook(params, { onlyNovedades: false });
    expect(fullWbResult.workbook.SheetNames).toEqual([
      'Asistencia del Día',
      'Faltas y Tarde',
      'Resumen',
    ]);
    expect(fullWbResult.workbook.Sheets['Asistencia del Día']['!autofilter']).toEqual({
      ref: 'A1:L4',
    });

    const novedadesSheetRows = XLSX.utils.sheet_to_json(
      fullWbResult.workbook.Sheets['Faltas y Tarde']
    );
    expect(novedadesSheetRows).toHaveLength(2);
    expect(novedadesSheetRows.map((r) => r.Estado)).toEqual(['Falta', 'Llegada tarde']);
    expect(novedadesSheetRows[0].Excusa).toBe('Pendiente');
    expect(novedadesSheetRows[0]['Motivo Excusa']).toBe('Cita médica EPS');

    const onlyNovedadesResult = await buildAsistenciaWorkbook(params, { onlyNovedades: true });
    expect(onlyNovedadesResult.fileName).toBe('Faltas_y_Tarde_Ficha_2847192_2026-12-10.xlsx');
    expect(onlyNovedadesResult.workbook.SheetNames).toEqual(['Faltas y Tarde']);
  });

  it('genera libro Excel del Reporte de Portería agrupado y con hoja Resumen por Ficha', async () => {
    const res = await buildPorteriaWorkbook({
      fecha: '2026-12-16',
      registros: [
        {
          id: 1,
          numero_ficha: '2847192',
          programa_formativo: 'ADSO',
          punto_acceso: 'Portería Occidente',
          fecha: '2026-12-16',
          documento: '1002345678',
          nombre: 'Juan Perez',
          hora_ingreso: '06:58:00',
        },
        {
          id: 2,
          numero_ficha: '2990001',
          programa_formativo: 'Gestión Administrativa',
          punto_acceso: 'Portería CLEM',
          fecha: '2026-12-16',
          documento: '1009998877',
          nombre: 'Ana Gomez',
          hora_ingreso: '07:05:00',
        },
      ],
    });

    expect(res.fileName).toBe('Reporte_Porteria_2026-12-16.xlsx');
    expect(res.workbook.SheetNames).toEqual(['Ingresos Portería', 'Resumen por Ficha']);
    const resumen = XLSX.utils.sheet_to_json(res.workbook.Sheets['Resumen por Ficha']);
    expect(resumen).toHaveLength(2);
    expect(resumen[0].Ficha).toBe('2847192');
    expect(resumen[0]['Ingresos en Portería']).toBe(1);
  });
});
