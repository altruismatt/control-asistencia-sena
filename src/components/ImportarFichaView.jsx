import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  Check,
  ClipboardList,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { createCentro, upsertAprendices } from '../services/attendanceService.js';
import {
  cleanDocumento,
  createPreviewRow,
  deduplicatePreviewRows,
  evaluatePreviewRows,
  formatNombre,
  isValidDocumento,
  isValidNombre,
} from '../utils/apprenticeParser.js';
import { parsePlainTextDetailed } from '../utils/csvParser.js';
import {
  ACCEPTED_DOCUMENT_TYPES,
  extractApprenticesFromDocument,
} from '../utils/documentParser.js';

export default function ImportarFichaView({
  centros,
  selectedCentroId,
  onSelectCentro,
  fichas,
  onCentroCreated,
  onImportCompleted,
  notify,
  isSupabaseReady,
  onOpenConfig,
}) {
  const [numeroFicha, setNumeroFicha] = useState('');
  const [programaFormativo, setProgramaFormativo] = useState('');
  const [inputMode, setInputMode] = useState('archivo'); // 'archivo' | 'pegar' | 'manual'
  const [previewRows, setPreviewRows] = useState([]);

  const [parsingFile, setParsingFile] = useState(false);
  const [parseStatus, setParseStatus] = useState('');
  const [savingBatch, setSavingBatch] = useState(false);

  // Estado pegado rápido
  const [pasteText, setPasteText] = useState('');

  // Estado creación rápida de Centro
  const [showNewCentro, setShowNewCentro] = useState(false);
  const [newCentroName, setNewCentroName] = useState('');
  const [creatingCentro, setCreatingCentro] = useState(false);

  // Estado aprendiz manual individual
  const [manualDoc, setManualDoc] = useState('');
  const [manualNombre, setManualNombre] = useState('');
  const [savingSingle, setSavingSingle] = useState(false);

  const fileInputRef = useRef(null);

  const evaluatedRows = useMemo(() => evaluatePreviewRows(previewRows), [previewRows]);
  const validRows = useMemo(() => evaluatedRows.filter((r) => r.isValid), [evaluatedRows]);
  const invalidCount = evaluatedRows.length - validRows.length;
  const duplicateCount = useMemo(
    () => evaluatedRows.filter((r) => r.isDuplicate).length,
    [evaluatedRows]
  );

  const handleQuickCreateCentro = async (e) => {
    e.preventDefault();
    if (!newCentroName.trim()) return;
    setCreatingCentro(true);
    try {
      const created = await createCentro(newCentroName);
      onCentroCreated(created);
      onSelectCentro(String(created.id));
      setNewCentroName('');
      setShowNewCentro(false);
      notify({
        type: 'success',
        title: 'Centro creado',
        message: `"${created.nombre}" quedó seleccionado.`,
      });
    } catch (err) {
      notify({ type: 'error', title: 'Error al crear centro', message: err.message });
    } finally {
      setCreatingCentro(false);
    }
  };

  const handleDocumentUpload = async (file) => {
    if (!file) return;
    setParsingFile(true);
    setParseStatus(`Analizando ${file.name}...`);

    try {
      const result = await extractApprenticesFromDocument(file, {
        fichaToIgnore: numeroFicha.trim(),
        onProgress: ({ page, totalPages, message }) => {
          if (message) setParseStatus(message);
          else if (page && totalPages) setParseStatus(`Leyendo página ${page} de ${totalPages}...`);
        },
      });

      if (!numeroFicha.trim() && result.detectedFicha) {
        setNumeroFicha(result.detectedFicha);
      }
      if (!programaFormativo.trim() && result.detectedPrograma) {
        setProgramaFormativo(result.detectedPrograma);
      }

      if (result.rows.length === 0) {
        notify({
          type: 'warning',
          title: 'No se detectaron aprendices',
          message:
            'El documento no tiene filas con documento (6-12 dígitos) y nombre reconocibles. Prueba copiar y pegar el listado en "Pegar Listado".',
        });
      } else {
        setPreviewRows(result.rows);
        const dupNote =
          result.duplicatesRemoved > 0
            ? ` (se omitieron ${result.duplicatesRemoved} repeticiones automáticamente)`
            : '';
        notify({
          type: 'success',
          title: `${result.fileTypeLabel} analizado`,
          message: `Se detectaron ${result.rows.length} aprendices únicos${dupNote}. Revisa y edita antes de guardar.`,
        });
      }
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al leer el documento',
        message: err.message || 'Verifica que el archivo no esté dañado o protegido.',
      });
    } finally {
      setParsingFile(false);
      setParseStatus('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleParsePastedText = () => {
    if (!pasteText.trim()) {
      notify({ type: 'warning', title: 'Texto vacío', message: 'Pega al menos una línea con documento y nombre.' });
      return;
    }

    const result = parsePlainTextDetailed(pasteText, numeroFicha.trim());
    if (!numeroFicha.trim() && result.detectedFicha) {
      setNumeroFicha(result.detectedFicha);
    }
    if (!programaFormativo.trim() && result.detectedPrograma) {
      setProgramaFormativo(result.detectedPrograma);
    }

    if (result.rows.length === 0) {
      notify({
        type: 'warning',
        title: 'Sin coincidencias',
        message: 'Cada fila debe tener un documento (6 a 12 dígitos) y el nombre completo.',
      });
      return;
    }

    const existingDocs = new Set(
      previewRows.map((r) => cleanDocumento(r.documento)).filter(Boolean)
    );
    const merged = deduplicatePreviewRows([...previewRows, ...result.rows]);
    const addedCount = merged.length - previewRows.length;
    const repeatedAgainstExisting = result.rows.filter((r) =>
      existingDocs.has(cleanDocumento(r.documento))
    ).length;
    const totalOmitted = (result.duplicatesRemoved || 0) + repeatedAgainstExisting;

    setPreviewRows(merged);
    setPasteText('');
    notify({
      type: addedCount > 0 ? 'success' : 'info',
      title: addedCount > 0 ? 'Filas únicas agregadas' : 'Aprendices ya listados',
      message:
        addedCount > 0
          ? `Se agregaron ${addedCount} aprendices únicos${totalOmitted > 0 ? ` (se omitieron ${totalOmitted} repetidos)` : ''}.`
          : `Los ${result.rows.length} aprendices detectados ya estaban en la vista previa; no se duplicaron.`,
    });
  };

  const handleAddManualToPreview = (e) => {
    e.preventDefault();
    const doc = cleanDocumento(manualDoc);
    const nombre = formatNombre(manualNombre);

    if (!isValidDocumento(doc)) {
      notify({
        type: 'warning',
        title: 'Documento inválido',
        message: 'El documento debe tener entre 6 y 12 dígitos numéricos.',
      });
      return;
    }
    if (!isValidNombre(nombre)) {
      notify({
        type: 'warning',
        title: 'Nombre inválido',
        message: 'Escribe el nombre completo del aprendiz.',
      });
      return;
    }

    if (previewRows.some((r) => cleanDocumento(r.documento) === doc)) {
      notify({
        type: 'info',
        title: 'Aprendiz ya listado',
        message: `El documento ${doc} ya se encuentra en la vista previa; no se duplicará.`,
      });
      return;
    }

    setPreviewRows((prev) => [createPreviewRow(doc, nombre, 'manual'), ...prev]);
    setManualDoc('');
    setManualNombre('');
    notify({
      type: 'info',
      title: 'Agregado a la vista previa',
      message: `${nombre} (${doc}) está listo para guardarse.`,
    });
  };

  const handleSaveSingleDirect = async () => {
    if (!isSupabaseReady) {
      onOpenConfig();
      return;
    }
    const doc = cleanDocumento(manualDoc);
    const nombre = formatNombre(manualNombre);

    if (!selectedCentroId) {
      notify({ type: 'warning', title: 'Falta Centro', message: 'Selecciona primero un Centro de Formación.' });
      return;
    }
    if (!numeroFicha.trim()) {
      notify({ type: 'warning', title: 'Falta Ficha', message: 'Escribe el número de Ficha.' });
      return;
    }
    if (!isValidDocumento(doc) || !isValidNombre(nombre)) {
      notify({
        type: 'warning',
        title: 'Datos incompletos',
        message: 'Verifica que el documento tenga 6-12 dígitos y el nombre sea válido.',
      });
      return;
    }

    setSavingSingle(true);
    try {
      await upsertAprendices(
        selectedCentroId,
        numeroFicha.trim(),
        [{ documento: doc, nombre }],
        programaFormativo.trim()
      );
      setManualDoc('');
      setManualNombre('');
      notify({
        type: 'success',
        title: 'Aprendiz guardado',
        message: `${nombre} fue registrado en la ficha ${numeroFicha.trim()}.`,
      });
      onImportCompleted({ centroId: selectedCentroId, ficha: numeroFicha.trim() });
    } catch (err) {
      notify({ type: 'error', title: 'Error al guardar', message: err.message });
    } finally {
      setSavingSingle(false);
    }
  };

  const handleRowChange = (tempId, field, value) => {
    setPreviewRows((prev) =>
      prev.map((row) =>
        row.tempId === tempId
          ? {
              ...row,
              [field]: field === 'documento' ? value.replace(/\D/g, '') : value,
            }
          : row
      )
    );
  };

  const handleDeleteRow = (tempId) => {
    setPreviewRows((prev) => prev.filter((row) => row.tempId !== tempId));
  };

  const handleDeduplicate = () => {
    const before = previewRows.length;
    const deduped = deduplicatePreviewRows(previewRows);
    setPreviewRows(deduped);
    notify({
      type: 'info',
      title: 'Duplicados eliminados',
      message: `Se removieron ${before - deduped.length} fila(s) repetidas.`,
    });
  };

  const handleSavePreviewToSupabase = async () => {
    if (!isSupabaseReady) {
      onOpenConfig();
      return;
    }
    if (!selectedCentroId) {
      notify({ type: 'warning', title: 'Falta Centro', message: 'Selecciona un Centro de Formación.' });
      return;
    }
    if (!numeroFicha.trim()) {
      notify({ type: 'warning', title: 'Falta Ficha', message: 'Ingresa el número de Ficha.' });
      return;
    }
    if (validRows.length === 0) {
      notify({
        type: 'warning',
        title: 'Sin filas válidas',
        message: 'Corrige los documentos (6-12 dígitos) y nombres antes de guardar.',
      });
      return;
    }

    setSavingBatch(true);
    try {
      const formattedPayload = validRows.map((row) => ({
        documento: cleanDocumento(row.documento),
        nombre: formatNombre(row.nombre),
      }));
      const saved = await upsertAprendices(
        selectedCentroId,
        numeroFicha.trim(),
        formattedPayload,
        programaFormativo.trim()
      );
      setPreviewRows([]);
      notify({
        type: 'success',
        title: 'Ficha guardada en Supabase',
        message: `Se registraron/actualizaron ${saved.length} aprendices en la ficha ${numeroFicha.trim()}.`,
      });
      onImportCompleted({ centroId: selectedCentroId, ficha: numeroFicha.trim() });
    } catch (err) {
      notify({ type: 'error', title: 'Error al guardar en Supabase', message: err.message });
    } finally {
      setSavingBatch(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Paso 1: Centro, Ficha y Programa */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-950">Cargar o Actualizar Ficha</h2>
            <p className="text-xs text-slate-500 sm:text-sm">
              Importa aprendices desde PDF, Excel, Word (.docx), CSV, TXT o registro manual.
            </p>
          </div>
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            Upsert
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Selector Centro */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="import-centro-select" className="text-sm font-semibold text-slate-800">
                1. Centro de Formación
              </label>
              <button
                type="button"
                onClick={() => setShowNewCentro((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Nuevo centro
              </button>
            </div>
            <select
              id="import-centro-select"
              value={selectedCentroId}
              onChange={(e) => onSelectCentro(e.target.value)}
              className="min-h-[46px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
            >
              <option value="">Selecciona un Centro de Formación...</option>
              {centros.map((centro) => (
                <option key={centro.id} value={String(centro.id)}>
                  {centro.nombre}
                </option>
              ))}
            </select>

            {showNewCentro && (
              <form onSubmit={handleQuickCreateCentro} className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newCentroName}
                  onChange={(e) => setNewCentroName(e.target.value)}
                  placeholder="Ej. Centro de Gestión Industrial"
                  className="min-h-[40px] flex-1 rounded-lg border border-emerald-400 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700"
                />
                <button
                  type="submit"
                  disabled={creatingCentro}
                  className="min-h-[40px] rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {creatingCentro ? 'Creando...' : 'Crear'}
                </button>
              </form>
            )}
          </div>

          {/* Número de Ficha */}
          <div>
            <label htmlFor="import-ficha-input" className="mb-1.5 block text-sm font-semibold text-slate-800">
              2. Número de Ficha
            </label>
            <input
              id="import-ficha-input"
              type="text"
              inputMode="numeric"
              value={numeroFicha}
              onChange={(e) => setNumeroFicha(e.target.value.trim())}
              placeholder="Ej. 2847192"
              className="min-h-[46px] w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
            />
            {fichas.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">Fichas del centro:</span>
                {fichas.slice(0, 6).map((f) => (
                  <button
                    key={f.numero_ficha}
                    type="button"
                    onClick={() => {
                      setNumeroFicha(f.numero_ficha);
                      if (f.programa_formativo) {
                        setProgramaFormativo(f.programa_formativo);
                      }
                    }}
                    className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold transition ${
                      numeroFicha === f.numero_ficha
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {f.numero_ficha}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Nombre del Programa Formativo */}
          <div className="md:col-span-2">
            <label
              htmlFor="import-programa-input"
              className="mb-1.5 block text-sm font-semibold text-slate-800"
            >
              3. Nombre del Programa Formativo
            </label>
            <input
              id="import-programa-input"
              type="text"
              value={programaFormativo}
              onChange={(e) => setProgramaFormativo(e.target.value)}
              placeholder="Ej. Tecnólogo en Análisis y Desarrollo de Software"
              className="min-h-[46px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>
        </div>
      </section>

      {/* Paso 2: Método de carga */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setInputMode('archivo')}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition sm:text-sm ${
              inputMode === 'archivo'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileUp className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Subir Archivo</span>
          </button>
          <button
            type="button"
            onClick={() => setInputMode('pegar')}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition sm:text-sm ${
              inputMode === 'pegar'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Pegar Listado</span>
          </button>
          <button
            type="button"
            onClick={() => setInputMode('manual')}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition sm:text-sm ${
              inputMode === 'manual'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Manual</span>
          </button>
        </div>

        {inputMode === 'archivo' && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_DOCUMENT_TYPES}
              className="hidden"
              onChange={(e) => handleDocumentUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={parsingFile}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleDocumentUpload(file);
              }}
              className="flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center transition hover:border-emerald-600 hover:bg-emerald-50/30 disabled:opacity-60"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-xs">
                {parsingFile ? (
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-700" strokeWidth={1.75} />
                ) : (
                  <Upload className="h-5 w-5" strokeWidth={1.75} />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 sm:text-base">
                  {parsingFile
                    ? parseStatus || 'Extrayendo aprendices...'
                    : 'Seleccionar o arrastrar documento con el listado'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Detecta documentos, nombres, ficha y programa; si un aprendiz se repite en el archivo, solo se carga 1 vez
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  <span className="rounded-md border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    PDF
                  </span>
                  <span className="rounded-md border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    Excel (.xlsx / .xls / .ods)
                  </span>
                  <span className="rounded-md border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    Word (.docx)
                  </span>
                  <span className="rounded-md border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    CSV / TXT / HTML
                  </span>
                </div>
              </div>
            </button>
          </div>
        )}

        {inputMode === 'pegar' && (
          <div className="space-y-3">
            <label
              htmlFor="paste-apprentices-textarea"
              className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"
            >
              <FileSpreadsheet className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
              Pega filas copiadas desde Excel, Word, PDF o SOFIA Plus
            </label>
            <textarea
              id="paste-apprentices-textarea"
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'1002345678;Ana María Gómez\n1098765432\tCarlos Andrés Pérez\nCC 1020304050 Laura Valentina Rojas'}
              className="w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
            />
            <button
              type="button"
              onClick={handleParsePastedText}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <ArrowDownToLine className="h-4 w-4" strokeWidth={1.75} />
              Detectar y agregar a la vista previa
            </button>
          </div>
        )}

        {inputMode === 'manual' && (
          <form onSubmit={handleAddManualToPreview} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="manual-doc" className="mb-1 block text-xs font-semibold text-slate-700">
                  Número de Documento (6-12 dígitos)
                </label>
                <input
                  id="manual-doc"
                  type="text"
                  inputMode="numeric"
                  value={manualDoc}
                  onChange={(e) => setManualDoc(e.target.value.replace(/\D/g, ''))}
                  placeholder="1002345678"
                  className="min-h-[46px] w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
                />
              </div>
              <div>
                <label htmlFor="manual-name" className="mb-1 block text-xs font-semibold text-slate-700">
                  Nombre Completo
                </label>
                <input
                  id="manual-name"
                  type="text"
                  value={manualNombre}
                  onChange={(e) => setManualNombre(e.target.value)}
                  placeholder="Laura Valentina Rojas"
                  className="min-h-[46px] w-full rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="submit"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                Agregar a vista previa
              </button>
              <button
                type="button"
                disabled={savingSingle}
                onClick={handleSaveSingleDirect}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
              >
                {savingSingle ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" strokeWidth={1.75} />
                )}
                Guardar aprendiz directo
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Paso 3: Tabla de vista previa editable */}
      {evaluatedRows.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Vista previa editable ({evaluatedRows.length})
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">
                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                  {validRows.length} válidos
                </span>
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                    <AlertCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {invalidCount} con errores
                  </span>
                )}
                {duplicateCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                    {duplicateCount} duplicados
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {duplicateCount > 0 && (
                <button
                  type="button"
                  onClick={handleDeduplicate}
                  className="min-h-[38px] rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Quitar duplicados
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewRows((prev) => [...prev, createPreviewRow('', '', 'manual')])}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                Fila
              </button>
              <button
                type="button"
                onClick={() => setPreviewRows([])}
                className="min-h-[38px] rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Vaciar
              </button>
            </div>
          </div>

          {/* Vista móvil (tarjetas editables táctiles) */}
          <div className="space-y-2.5 md:hidden">
            {evaluatedRows.map((row, idx) => (
              <div
                key={row.tempId}
                className={`rounded-lg border p-3 ${
                  !row.isValid
                    ? 'border-rose-300 bg-rose-50/50'
                    : row.isDuplicate
                      ? 'border-amber-300 bg-amber-50/50'
                      : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">#{idx + 1}</span>
                  <div className="flex items-center gap-2">
                    {!row.isValid && (
                      <span className="text-[11px] font-semibold text-rose-700">
                        Revisar datos
                      </span>
                    )}
                    {row.isDuplicate && (
                      <span className="text-[11px] font-semibold text-amber-800">
                        Duplicado
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(row.tempId)}
                      className="rounded-md p-1.5 text-rose-600 hover:bg-rose-100"
                      aria-label={`Eliminar fila ${idx + 1}`}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={row.documento}
                    onChange={(e) => handleRowChange(row.tempId, 'documento', e.target.value)}
                    placeholder="Documento (6-12 dígitos)"
                    className={`min-h-[40px] w-full rounded-lg border bg-white px-3 font-mono text-sm font-semibold outline-none ${
                      row.validDoc ? 'border-slate-300' : 'border-rose-400'
                    }`}
                  />
                  <input
                    type="text"
                    value={row.nombre}
                    onChange={(e) => handleRowChange(row.tempId, 'nombre', e.target.value)}
                    placeholder="Nombre completo"
                    className={`min-h-[40px] w-full rounded-lg border bg-white px-3 text-sm outline-none ${
                      row.validName ? 'border-slate-300' : 'border-rose-400'
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Vista PC (tabla editable) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <th className="w-12 py-2.5 pr-3">#</th>
                  <th className="w-48 py-2.5 pr-3">Documento</th>
                  <th className="py-2.5 pr-3">Nombre Completo</th>
                  <th className="w-32 py-2.5 pr-3">Estado</th>
                  <th className="w-14 py-2.5 text-right">Quitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evaluatedRows.map((row, idx) => (
                  <tr key={row.tempId} className={!row.isValid ? 'bg-rose-50/40' : ''}>
                    <td className="py-2 pr-3 font-mono text-xs text-slate-400">{idx + 1}</td>
                    <td className="py-2 pr-3">
                      <input
                        type="text"
                        value={row.documento}
                        onChange={(e) => handleRowChange(row.tempId, 'documento', e.target.value)}
                        className={`w-full rounded-md border px-2.5 py-1.5 font-mono text-sm outline-none focus:border-emerald-700 ${
                          row.validDoc ? 'border-slate-300 bg-white' : 'border-rose-400 bg-rose-50'
                        }`}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="text"
                        value={row.nombre}
                        onChange={(e) => handleRowChange(row.tempId, 'nombre', e.target.value)}
                        className={`w-full rounded-md border px-2.5 py-1.5 text-sm outline-none focus:border-emerald-700 ${
                          row.validName ? 'border-slate-300 bg-white' : 'border-rose-400 bg-rose-50'
                        }`}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      {!row.isValid ? (
                        <span className="inline-flex rounded-md bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                          Inválido
                        </span>
                      ) : row.isDuplicate ? (
                        <span className="inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          Duplicado
                        </span>
                      ) : (
                        <span className="inline-flex rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          Listo
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.tempId)}
                        className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Eliminar fila ${idx + 1}`}
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Botón guardar masivo */}
          <div className="mt-5 flex flex-col items-stretch justify-between gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center">
            <p className="text-xs text-slate-500">
              Si un documento ya existe en Supabase, sus datos y ficha se actualizarán automáticamente (<code className="font-mono">upsert</code>).
            </p>
            <button
              type="button"
              disabled={savingBatch || validRows.length === 0}
              onClick={handleSavePreviewToSupabase}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-6 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              {savingBatch ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Guardando en Supabase...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" strokeWidth={1.75} />
                  Guardar {validRows.length} aprendi{validRows.length === 1 ? 'z' : 'ces'}
                </>
              )}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
