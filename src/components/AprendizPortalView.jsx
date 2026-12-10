import { useCallback, useEffect, useState } from 'react';
import { Calendar, Eye, Loader2, Search, UserCheck, X } from 'lucide-react';
import { consultarAsistenciaAprendiz } from '../services/attendanceService.js';
import {
  formatDateDisplay,
  formatTimeDisplay,
  getTodayLocalISO,
} from '../utils/dateUtils.js';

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
        const data = await consultarAsistenciaAprendiz(cleanDoc, dateToSearch);
        setResult(data);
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
    await runLookup(documento, fecha);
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
                ? `Sesión activa (${userEmail}) · Consulta tu estado sin permisos de edición.`
                : 'Consulta tu información básica y el estado de asistencia con tu documento.'}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
            Solo lectura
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
            <div>
              <span className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Centro de Formación
              </span>
              <p className="text-sm font-medium text-slate-900">{result.centro_nombre}</p>
            </div>
            <div>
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
            Vista informativa de solo lectura. Para correcciones comunícate con tu instructor.
          </p>
        </section>
      )}
    </div>
  );
}
