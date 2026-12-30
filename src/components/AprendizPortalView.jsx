import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  DoorOpen,
  FileText,
  FileUp,
  Loader2,
  LogOut,
  Paperclip,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  consultarAsistenciaAprendiz,
  consultarPermisosSalidaAprendiz,
  registrarExcusaAprendiz,
  registrarPermisoSalidaAprendiz,
  validateExcusaFile,
} from '../services/attendanceService.js';
import {
  formatDateDisplay,
  formatTimeDisplay,
  getTodayLocalISO,
} from '../utils/dateUtils.js';

const EXCUSA_BADGE = {
  Pendiente: {
    box: 'border-amber-200 bg-amber-50 text-amber-900',
    icon: Clock,
    label: 'Pendiente de revisión',
  },
  Aprobada: {
    box: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    icon: CheckCircle2,
    label: 'Aprobada',
  },
  Denegada: {
    box: 'border-rose-200 bg-rose-50 text-rose-900',
    icon: XCircle,
    label: 'Denegada',
  },
};

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const STATUS_BADGE = {
  Asistió: {
    box: 'border-emerald-200 bg-emerald-50 text-emerald-950',
    dot: 'bg-emerald-600',
    label: 'Asistió',
  },
  'Llegada tarde': {
    box: 'border-amber-200 bg-amber-50 text-amber-950',
    dot: 'bg-amber-500',
    label: 'Llegada tarde',
  },
  Falta: {
    box: 'border-rose-200 bg-rose-50 text-rose-950',
    dot: 'bg-rose-600',
    label: 'Falta',
  },
  Pendiente: {
    box: 'border-slate-200 bg-slate-50 text-slate-700',
    dot: 'bg-slate-400',
    label: 'Pendiente',
  },
};

export default function AprendizPortalView({
  isSupabaseReady,
  initialDocumento = '',
  userEmail = '',
  notify,
}) {
  const [documento, setDocumento] = useState(() => String(initialDocumento ?? '').replace(/\D/g, ''));
  const [fecha, setFecha] = useState(() => getTodayLocalISO());
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [lastSearchedDoc, setLastSearchedDoc] = useState('');

  const [excusaFecha, setExcusaFecha] = useState(() => getTodayLocalISO());
  const [excusaMotivo, setExcusaMotivo] = useState('');
  const [excusaFile, setExcusaFile] = useState(null);
  const [submittingExcusa, setSubmittingExcusa] = useState(false);
  const excusaFileInputRef = useRef(null);

  const [permisosSalida, setPermisosSalida] = useState([]);
  const [salidaFecha, setSalidaFecha] = useState(() => getTodayLocalISO());
  const [salidaHora, setSalidaHora] = useState('');
  const [salidaMotivo, setSalidaMotivo] = useState('');
  const [salidaFile, setSalidaFile] = useState(null);
  const [submittingSalida, setSubmittingSalida] = useState(false);
  const salidaFileInputRef = useRef(null);

  const todayISO = getTodayLocalISO();

  const runLookup = useCallback(
    async (docToSearch, dateToSearch) => {
      if (!isSupabaseReady) {
        notify({
          type: 'warning',
          title: 'Base de datos no conectada',
          message: 'El administrador debe configurar primero la conexión con Supabase.',
        });
        return;
      }

      const cleanDoc = String(docToSearch ?? '').replace(/\D/g, '');
      if (cleanDoc.length < 6 || cleanDoc.length > 12) {
        notify({
          type: 'warning',
          title: 'Documento inválido',
          message: 'Ingresa un número de documento válido de 6 a 12 dígitos.',
        });
        return;
      }

      setLoading(true);
      try {
        const [data, salidasList] = await Promise.all([
          consultarAsistenciaAprendiz(cleanDoc, dateToSearch),
          consultarPermisosSalidaAprendiz(cleanDoc, 10),
        ]);
        setResult(data);
        setPermisosSalida(salidasList);
        setLastSearchedDoc(cleanDoc);
      } catch (err) {
        notify({
          type: 'error',
          title: 'No se pudo consultar',
          message: err.message,
        });
      } finally {
        setLoading(false);
      }
    },
    [isSupabaseReady, notify]
  );

  useEffect(() => {
    const cleanInit = String(initialDocumento ?? '').replace(/\D/g, '');
    if (!isSupabaseReady || cleanInit.length < 6) return undefined;
    const timer = setTimeout(() => {
      runLookup(cleanInit, fecha);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialDocumento, isSupabaseReady, fecha, runLookup]);

  const handleConsultar = async (e) => {
    e.preventDefault();
    setExcusaFecha(fecha);
    await runLookup(documento, fecha);
  };

  const handleSelectSalidaFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      validateExcusaFile(file);
      setSalidaFile(file);
    } catch (err) {
      setSalidaFile(null);
      if (salidaFileInputRef.current) salidaFileInputRef.current.value = '';
      notify({
        type: 'warning',
        title: 'Archivo no válido',
        message: err.message,
      });
    }
  };

  const handleSubmitSalida = async (e) => {
    e.preventDefault();
    if (!lastSearchedDoc) return;
    setSubmittingSalida(true);
    try {
      const res = await registrarPermisoSalidaAprendiz({
        documento: lastSearchedDoc,
        fecha: salidaFecha || todayISO,
        horaSalida: salidaHora,
        motivo: salidaMotivo,
        file: salidaFile,
      });
      setSalidaMotivo('');
      setSalidaHora('');
      setSalidaFile(null);
      if (salidaFileInputRef.current) salidaFileInputRef.current.value = '';
      notify({
        type: 'success',
        title: 'Permiso de salida enviado',
        message: res?.mensaje || 'Tu solicitud quedó registrada para aprobación.',
      });
      const updated = await consultarPermisosSalidaAprendiz(lastSearchedDoc, 10);
      setPermisosSalida(updated);
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo enviar el permiso',
        message: err.message,
      });
    } finally {
      setSubmittingSalida(false);
    }
  };

  const handleSelectExcusaFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      validateExcusaFile(file);
      setExcusaFile(file);
    } catch (err) {
      setExcusaFile(null);
      if (excusaFileInputRef.current) excusaFileInputRef.current.value = '';
      notify({
        type: 'warning',
        title: 'Archivo no válido',
        message: err.message,
      });
    }
  };

  const handleClearExcusaFile = () => {
    setExcusaFile(null);
    if (excusaFileInputRef.current) {
      excusaFileInputRef.current.value = '';
    }
  };

  const handleSubmitExcusa = async (e) => {
    e.preventDefault();
    if (!result?.encontrado) return;

    setSubmittingExcusa(true);
    try {
      const response = await registrarExcusaAprendiz({
        documento: result.documento,
        fecha: excusaFecha,
        motivo: excusaMotivo,
        file: excusaFile,
      });

      notify({
        type: 'success',
        title: 'Excusa médica enviada',
        message: response.mensaje,
      });
      setExcusaMotivo('');
      handleClearExcusaFile();
      await runLookup(result.documento, fecha);
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo enviar la excusa',
        message: err.message,
      });
    } finally {
      setSubmittingExcusa(false);
    }
  };

  const statusMeta = result?.encontrado
    ? STATUS_BADGE[result.estado] || STATUS_BADGE.Pendiente
    : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Encabezado informativo solo lectura */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-950 sm:text-xl">
              Consulta de Asistencia del Aprendiz
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              {userEmail
                ? `Sesión activa (${userEmail}) · Consulta tu asistencia y radica excusas médicas sin modificar registros.`
                : 'Consulta tu asistencia y radica excusas médicas con soporte para revisión del instructor.'}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            Portal Aprendiz
          </span>
        </div>

        <form onSubmit={handleConsultar} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label
                htmlFor="aprendiz-doc-input"
                className="mb-1 block text-xs font-semibold tracking-wider text-slate-500 uppercase"
              >
                Número de Documento
              </label>
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
                  strokeWidth={1.75}
                />
                <input
                  id="aprendiz-doc-input"
                  type="text"
                  inputMode="numeric"
                  value={documento}
                  onChange={(e) => setDocumento(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ej. 1002345678"
                  className="min-h-[46px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-10 pl-10 font-mono text-base font-semibold text-slate-950 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
                />
                {documento && (
                  <button
                    type="button"
                    onClick={() => {
                      setDocumento('');
                      setResult(null);
                    }}
                    aria-label="Limpiar documento"
                    className="absolute right-2 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}
              </div>
            </div>

            <div className="sm:col-span-5">
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="aprendiz-fecha-input"
                  className="text-xs font-semibold tracking-wider text-slate-500 uppercase"
                >
                  Fecha
                </label>
                {fecha !== todayISO && (
                  <button
                    type="button"
                    onClick={() => setFecha(todayISO)}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline"
                  >
                    Hoy
                  </button>
                )}
              </div>
              <div className="relative">
                <Calendar
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  strokeWidth={1.75}
                />
                <input
                  id="aprendiz-fecha-input"
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value || todayISO)}
                  className="min-h-[46px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Consultando...
              </>
            ) : (
              <>
                <UserCheck className="h-4 w-4" strokeWidth={1.75} />
                Consultar asistencia
              </>
            )}
          </button>
        </form>
      </section>

      {/* Resultado */}
      {result && !result.encontrado && (
        <section className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-900">
            No encontramos un aprendiz con el documento <span className="font-mono">{lastSearchedDoc}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Verifica que el número esté bien escrito o confirma con tu instructor si ya fuiste cargado en la ficha.
          </p>
        </section>
      )}

      {result && result.encontrado && statusMeta && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          {/* Estado de la fecha consultada */}
          <div className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${statusMeta.box}`}>
            <div>
              <span className="text-[11px] font-semibold tracking-wider uppercase opacity-75">
                Estado el {formatDateDisplay(result.fecha)}
              </span>
              <div className="mt-1 flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
                <p className="text-lg font-bold">{statusMeta.label}</p>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <span className="text-[11px] font-semibold tracking-wider uppercase opacity-75">
                Hora de registro
              </span>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums">
                {result.hora_registro ? formatTimeDisplay(result.hora_registro) : 'Sin marcar'}
              </p>
            </div>
          </div>

          {/* Información básica del aprendiz */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Aprendiz
              </span>
              <p className="text-base font-bold text-slate-950">{result.nombre}</p>
            </div>
            <div>
              <span className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Documento
              </span>
              <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {result.documento}
              </p>
            </div>
            <div>
              <span className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Ficha
              </span>
              <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {result.numero_ficha}
              </p>
            </div>
            <div className="sm:col-span-2">
              <span className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Programa Formativo
              </span>
              <p className="text-sm font-medium text-slate-900">
                {result.programa_formativo || 'Sin definir'}
              </p>
            </div>
          </div>

          {/* Historial reciente (solo lectura) */}
          {Array.isArray(result.historial) && result.historial.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Últimos registros recientes
              </h3>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {result.historial.map((item) => {
                  const rowBadge = STATUS_BADGE[item.estado] || STATUS_BADGE.Pendiente;
                  return (
                    <div
                      key={`${item.fecha}-${item.hora_registro || 'na'}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs sm:text-sm"
                    >
                      <span className="font-medium text-slate-800">
                        {formatDateDisplay(item.fecha)}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {item.hora_registro ? formatTimeDisplay(item.hora_registro) : '—'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${rowBadge.box}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${rowBadge.dot}`} />
                          {item.estado}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-center text-[11px] text-slate-400">
            Los registros de asistencia solo pueden ser modificados por un instructor o administrador autorizado.
          </p>
        </section>
      )}

      {result && result.encontrado && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-950 sm:text-lg">
              <FileText className="h-5 w-5 text-emerald-700" strokeWidth={1.75} />
              Excusa médica o justificación de falta
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Adjunta tu incapacidad o soporte médico (PDF o foto) y explica brevemente el motivo de tu inasistencia para que el instructor la apruebe o deniegue.
            </p>
          </div>

          <form onSubmit={handleSubmitExcusa} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="excusa-fecha-input"
                    className="text-xs font-semibold tracking-wider text-slate-500 uppercase"
                  >
                    Fecha de la novedad
                  </label>
                  {excusaFecha !== result.fecha && (
                    <button
                      type="button"
                      onClick={() => setExcusaFecha(result.fecha)}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      Usar fecha consultada
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Calendar
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <input
                    id="excusa-fecha-input"
                    type="date"
                    value={excusaFecha}
                    onChange={(e) => setExcusaFecha(e.target.value || todayISO)}
                    required
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
                  />
                </div>
              </div>

              <div className="sm:col-span-7">
                <span className="mb-1 block text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Soporte médico (PDF o imagen, máx. 5 MB)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100">
                    <FileUp className="h-4 w-4 text-emerald-700" strokeWidth={1.75} />
                    <span>{excusaFile ? 'Cambiar soporte' : 'Subir excusa médica'}</span>
                    <input
                      ref={excusaFileInputRef}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                      onChange={handleSelectExcusaFile}
                      className="sr-only"
                    />
                  </label>
                  {excusaFile && (
                    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-900">
                      <Paperclip className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="truncate max-w-[160px]">{excusaFile.name}</span>
                      <span className="shrink-0 text-[11px] opacity-75">
                        ({formatBytes(excusaFile.size)})
                      </span>
                      <button
                        type="button"
                        onClick={handleClearExcusaFile}
                        aria-label="Quitar archivo"
                        className="rounded p-0.5 text-emerald-800 hover:bg-emerald-100"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="excusa-motivo-input"
                  className="text-xs font-semibold tracking-wider text-slate-500 uppercase"
                >
                  Causa o descripción de la excusa *
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {excusaMotivo.length}/1500
                </span>
              </div>
              <textarea
                id="excusa-motivo-input"
                rows={3}
                maxLength={1500}
                value={excusaMotivo}
                onChange={(e) => setExcusaMotivo(e.target.value)}
                placeholder="Ej. Incapacidad médica por cita odontológica de urgencia en EPS o calamidad familiar debidamente soportada..."
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
              />
            </div>

            <button
              type="submit"
              disabled={submittingExcusa}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 sm:w-auto"
            >
              {submittingExcusa ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Enviando excusa...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" strokeWidth={1.75} />
                  Enviar excusa para revisión
                </>
              )}
            </button>
          </form>

          {/* Historial de excusas radicadas por este aprendiz */}
          <div>
            <h4 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Mis excusas radicadas ({Array.isArray(result.excusas) ? result.excusas.length : 0})
            </h4>
            {!Array.isArray(result.excusas) || result.excusas.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
                Aún no has enviado excusas médicas con este documento.
              </div>
            ) : (
              <div className="space-y-2.5">
                {result.excusas.map((exc) => {
                  const meta = EXCUSA_BADGE[exc.estado] || EXCUSA_BADGE.Pendiente;
                  const StatusIcon = meta.icon;
                  return (
                    <article
                      key={exc.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 sm:text-sm">
                          Fecha falta: {formatDateDisplay(exc.fecha)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${meta.box}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
                        {exc.motivo}
                      </p>
                      {exc.tiene_archivo && (
                        <p className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                          <Paperclip className="h-3 w-3" strokeWidth={1.75} />
                          Soporte adjunto: {exc.archivo_nombre || 'Documento médico'}
                        </p>
                      )}
                      {exc.observacion_admin && (
                        <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <span className="font-semibold text-slate-900">
                            Observación del instructor:
                          </span>{' '}
                          {exc.observacion_admin}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Módulo de Permisos de Salida del Aprendiz */}
      {result && result.encontrado && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700">
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-950 sm:text-base">
                Solicitar / Subir Permiso de Salida
              </h3>
              <p className="text-xs text-slate-500">
                Registra tu solicitud de salida con motivo y soporte opcional (foto o PDF). Una vez
                aprobado, en Portería podrán verificarlo con tu documento.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSubmitSalida}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="aprendiz-salida-fecha"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Fecha de salida
                </label>
                <input
                  id="aprendiz-salida-fecha"
                  type="date"
                  required
                  value={salidaFecha}
                  onChange={(e) => setSalidaFecha(e.target.value || todayISO)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label
                  htmlFor="aprendiz-salida-hora"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Hora aproximada de salida (opcional)
                </label>
                <input
                  id="aprendiz-salida-hora"
                  type="time"
                  value={salidaHora}
                  onChange={(e) => setSalidaHora(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="aprendiz-salida-motivo"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Motivo del permiso de salida
              </label>
              <textarea
                id="aprendiz-salida-motivo"
                rows={2}
                required
                value={salidaMotivo}
                onChange={(e) => setSalidaMotivo(e.target.value)}
                placeholder="Ej. Cita médica, calamidad doméstica o diligencia autorizada..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Adjuntar soporte o formato de permiso (PDF o imagen, máx. 5 MB - opcional)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={salidaFileInputRef}
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handleSelectSalidaFile}
                  className="text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800"
                />
                {salidaFile && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-xs font-medium text-emerald-800">
                    <Paperclip className="h-3.5 w-3.5" />
                    {salidaFile.name} ({formatBytes(salidaFile.size)})
                  </span>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingSalida || salidaMotivo.trim().length < 5}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 text-sm font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-50"
            >
              {submittingSalida ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Enviando permiso...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" strokeWidth={1.75} />
                  Enviar permiso de salida
                </>
              )}
            </button>
          </form>

          <div>
            <h4 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Mis permisos de salida ({permisosSalida.length})
            </h4>
            {permisosSalida.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
                Aún no tienes permisos de salida registrados.
              </div>
            ) : (
              <div className="space-y-2.5">
                {permisosSalida.map((ps) => {
                  const statusBox =
                    ps.estado === 'Aprobado'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : ps.estado === 'Denegado'
                        ? 'border-rose-200 bg-rose-50 text-rose-900'
                        : 'border-amber-200 bg-amber-50 text-amber-900';
                  return (
                    <article
                      key={ps.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 sm:text-sm">
                          {formatDateDisplay(ps.fecha)}
                          {ps.hora_salida_autorizada
                            ? ` · ${formatTimeDisplay(ps.hora_salida_autorizada)}`
                            : ''}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${statusBox}`}
                          >
                            {ps.estado}
                          </span>
                          {ps.hora_salida_real && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-900">
                              <DoorOpen className="h-3 w-3" />
                              Salió {formatTimeDisplay(ps.hora_salida_real)}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-700 sm:text-sm">{ps.motivo}</p>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
