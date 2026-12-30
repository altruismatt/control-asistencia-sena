import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  fetchUltimosIngresosPorteria,
  registrarIngresoPorteria,
  validatePorteriaToken,
  verificarSalidaPorteria,
} from '../services/attendanceService.js';
import { formatDateDisplay, formatTimeDisplay, getTodayLocalISO } from '../utils/dateUtils.js';
import BrandMark from './BrandMark.jsx';

const PORTERIA_SEDE_STORAGE_KEY = 'sena_porteria_sede_selected';

export default function PorteriaKioskView({ token }) {
  const [status, setStatus] = useState('validating'); // 'validating' | 'ready' | 'invalid' | 'error'
  const [puntoAcceso, setPuntoAcceso] = useState('Portería SENA');
  const [fixedCentroId, setFixedCentroId] = useState(null);
  const [sedes, setSedes] = useState([]);
  const [selectedSedeNombre, setSelectedSedeNombre] = useState(
    () => window.localStorage.getItem(PORTERIA_SEDE_STORAGE_KEY) || ''
  );
  const [totalHoy, setTotalHoy] = useState(0);
  const [recentItems, setRecentItems] = useState([]);
  const [errorBanner, setErrorBanner] = useState('');

  const [documento, setDocumento] = useState('');
  const [actionMode, setActionMode] = useState('ingreso'); // 'ingreso' | 'salida'
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
  );

  const inputRef = useRef(null);
  const todayISO = getTodayLocalISO();

  useEffect(() => {
    const interval = setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString('es-CO', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      const res = await fetchUltimosIngresosPorteria(token, 10);
      if (res?.valid) {
        setRecentItems(Array.isArray(res.items) ? res.items : []);
        if (typeof res.total_hoy === 'number') {
          setTotalHoy(res.total_hoy);
        }
      }
    } catch {
      // Silencioso en recarga secundaria
    }
  }, [token]);

  const verifyAccess = useCallback(async () => {
    setStatus('validating');
    setErrorBanner('');
    try {
      const res = await validatePorteriaToken(token);
      if (!res?.valid) {
        setStatus('invalid');
        return;
      }
      setPuntoAcceso(res.nombre || 'Portería SENA');
      setFixedCentroId(res.centro_id ?? null);
      const sedesList = Array.isArray(res.sedes) ? res.sedes : [];
      setSedes(sedesList);
      if (!res.centro_id && sedesList.length > 0) {
        const stored = window.localStorage.getItem(PORTERIA_SEDE_STORAGE_KEY) || '';
        const validStored = sedesList.some((s) => s.nombre === stored);
        if (!validStored) {
          setSelectedSedeNombre(sedesList[0].nombre);
          window.localStorage.setItem(PORTERIA_SEDE_STORAGE_KEY, sedesList[0].nombre);
        }
      }
      setTotalHoy(typeof res.total_hoy === 'number' ? res.total_hoy : 0);
      setStatus('ready');
      await loadRecent();
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    } catch (err) {
      setErrorBanner(err.message || 'No se pudo conectar con la base de datos.');
      setStatus('error');
    }
  }, [token, loadRecent]);

  useEffect(() => {
    const timer = setTimeout(() => {
      verifyAccess();
    }, 0);
    return () => clearTimeout(timer);
  }, [verifyAccess]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = documento.replace(/\D/g, '');
    if (!cleaned) {
      inputRef.current?.focus();
      return;
    }

    const effectivePuntoAcceso =
      !fixedCentroId && selectedSedeNombre ? `Portería ${selectedSedeNombre}` : puntoAcceso;

    setSubmitting(true);
    try {
      if (actionMode === 'salida') {
        const res = await verificarSalidaPorteria(token, cleaned, effectivePuntoAcceso);
        if (res?.code === 'INVALID_TOKEN') {
          setStatus('invalid');
          return;
        }
        if (res?.ok) {
          setLastResult({
            mode: 'salida',
            type: res.already_exited ? 'already' : 'success',
            aprendiz: res.aprendiz,
            permiso: res.permiso,
            hora: res.hora_salida,
            puntoAcceso: res.punto_salida || effectivePuntoAcceso,
            alreadyRegistered: Boolean(res.already_exited),
          });
          setDocumento('');
        } else {
          setLastResult({
            mode: 'salida',
            type: 'error',
            code: res?.code || 'ERROR',
            documento: cleaned,
            aprendiz: res?.aprendiz || null,
            hasPending: Boolean(res?.has_pending),
            message:
              res?.code === 'NOT_FOUND'
                ? 'Aprendiz no registrado o no encontrado en la base de datos.'
                : res?.message || 'No tiene permiso de salida aprobado para hoy.',
          });
          setDocumento('');
        }
        return;
      }

      const res = await registrarIngresoPorteria(token, cleaned, effectivePuntoAcceso);

      if (res?.code === 'INVALID_TOKEN') {
        setStatus('invalid');
        return;
      }

      if (res?.ok) {
        setLastResult({
          mode: 'ingreso',
          type: res.already_registered ? 'already' : 'success',
          aprendiz: res.aprendiz,
          hora: res.hora_ingreso,
          puntoAcceso: res.punto_acceso || puntoAcceso,
          alreadyRegistered: Boolean(res.already_registered),
        });
        if (typeof res.total_hoy === 'number') {
          setTotalHoy(res.total_hoy);
        }
        setDocumento('');
        await loadRecent();
      } else {
        setLastResult({
          mode: 'ingreso',
          type: 'error',
          code: res?.code || 'ERROR',
          documento: cleaned,
          message:
            res?.code === 'NOT_FOUND'
              ? 'Aprendiz no registrado o no encontrado en la base de datos.'
              : res?.message || 'No se pudo registrar el ingreso.',
        });
        setDocumento('');
      }
    } catch (err) {
      setLastResult({
        mode: actionMode,
        type: 'error',
        documento: cleaned,
        message: err.message || 'Error de conexión.',
      });
    } finally {
      setSubmitting(false);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await loadRecent();
    } finally {
      setRefreshing(false);
      inputRef.current?.focus();
    }
  };

  if (status === 'validating') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-8 py-10 text-center shadow-xs">
          <BrandMark className="h-12 w-12" />
          <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
          <p className="text-sm font-semibold text-slate-800">Verificando acceso de portería...</p>
        </div>
      </div>
    );
  }

  if (status === 'invalid') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-xs sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" strokeWidth={1.75} />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-950">Enlace de portería no válido</h1>
          <p className="mt-2 text-sm text-slate-600">
            Este enlace fue desactivado o regenerado por el administrador. Solicita el nuevo enlace
            de portería para continuar registrando ingresos.
          </p>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-xs sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <AlertCircle className="h-6 w-6" strokeWidth={1.75} />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-950">Sin conexión con el servidor</h1>
          <p className="mt-2 text-sm text-slate-600">{errorBanner}</p>
          <button
            type="button"
            onClick={verifyAccess}
            className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Encabezado limpio para portería */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight text-slate-950 sm:text-lg">
                Registro de Ingreso · Portería
              </h1>
              <p className="truncate text-xs font-medium text-emerald-700">
                {!fixedCentroId && selectedSedeNombre
                  ? `Portería ${selectedSedeNombre}`
                  : puntoAcceso}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">{clockText}</p>
              <p className="text-[11px] text-slate-500 capitalize">
                {formatDateDisplay(todayISO)}
              </p>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-900">
              <UserCheck className="h-4 w-4 shrink-0 text-emerald-700" strokeWidth={1.75} />
              <div className="leading-tight">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  Hoy
                </p>
                <p className="text-sm font-bold tabular-nums">{totalHoy}</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
        {/* Selector de Sede (solo en enlace unificado; se recuerda en este equipo) */}
        {!fixedCentroId && sedes.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Sede actual
              </span>
              <span className="text-[11px] text-slate-400">Se guarda en este dispositivo</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {sedes.map((s) => {
                const isSelected = selectedSedeNombre === s.nombre;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedSedeNombre(s.nombre);
                      window.localStorage.setItem(PORTERIA_SEDE_STORAGE_KEY, s.nombre);
                      inputRef.current?.focus();
                    }}
                    className={`min-h-[40px] rounded-lg border px-3 text-xs font-bold transition sm:text-sm ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                    }`}
                  >
                    {s.nombre}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Tarjeta principal de captura rápida */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
          {/* Selector Ingreso / Salida */}
          <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setActionMode('ingreso');
                setLastResult(null);
                inputRef.current?.focus();
              }}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-bold transition ${
                actionMode === 'ingreso'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <LogIn className="h-4 w-4" />
              Registrar Ingreso
            </button>
            <button
              type="button"
              onClick={() => {
                setActionMode('salida');
                setLastResult(null);
                inputRef.current?.focus();
              }}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-bold transition ${
                actionMode === 'salida'
                  ? 'bg-indigo-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <LogOut className="h-4 w-4" />
              Verificar Salida
            </button>
          </div>

          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-950 sm:text-lg">
                {actionMode === 'salida'
                  ? 'Verificar permiso de salida'
                  : 'Ingresar número de documento'}
              </h2>
              <p className="text-xs text-slate-500 sm:text-sm">
                {actionMode === 'salida'
                  ? 'Digita el documento para confirmar si el aprendiz tiene permiso de salida aprobado hoy.'
                  : 'Digita o escanea la cédula/TI del aprendiz y presiona Enviar.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
              Activo
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <input
                ref={inputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                enterKeyHint="send"
                autoFocus
                disabled={submitting}
                value={documento}
                onChange={(e) => setDocumento(e.target.value.replace(/\D/g, ''))}
                placeholder="Ej. 1023456789"
                aria-label="Número de documento del aprendiz"
                className="min-h-[60px] w-full rounded-xl border-2 border-slate-300 bg-slate-50 px-4 pr-12 font-mono text-2xl font-bold tracking-wider text-slate-950 placeholder:font-sans placeholder:text-lg placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none disabled:opacity-60"
              />
              {documento && !submitting && (
                <button
                  type="button"
                  onClick={() => {
                    setDocumento('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Limpiar documento"
                  className="absolute top-1/2 right-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || documento.length < 5}
              className={`flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-white shadow-xs transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
                actionMode === 'salida'
                  ? 'bg-indigo-700 hover:bg-indigo-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  {actionMode === 'salida' ? 'Verificando permiso...' : 'Registrando ingreso...'}
                </>
              ) : actionMode === 'salida' ? (
                <>
                  <LogOut className="h-5 w-5" strokeWidth={2} />
                  Verificar y Registrar Salida
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
                  Registrar Ingreso
                </>
              )}
            </button>
          </form>

          {/* Resultado inmediato grande y claro */}
          {lastResult && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-5 rounded-xl border-2 p-4 sm:p-5 ${
                lastResult.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : lastResult.type === 'already'
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-rose-300 bg-rose-50 text-rose-950'
              }`}
            >
              {lastResult.type === 'error' ? (
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
                  <div>
                    <p className="text-base font-bold">
                      {lastResult.code === 'NOT_FOUND'
                        ? 'Aprendiz no registrado o no encontrado en la base de datos'
                        : lastResult.code === 'NO_PERMIT'
                          ? 'NO tiene permiso de salida aprobado'
                          : 'No se pudo completar el registro'}
                    </p>
                    {lastResult.aprendiz && (
                      <p className="mt-0.5 text-sm font-bold text-rose-950">
                        {lastResult.aprendiz.nombre} · Ficha {lastResult.aprendiz.numero_ficha}
                      </p>
                    )}
                    <p className="mt-0.5 text-sm text-rose-800">
                      Documento{' '}
                      <span className="font-mono font-semibold">{lastResult.documento}</span>
                      {lastResult.code === 'NOT_FOUND'
                        ? ' no figura en ninguna ficha registrada.'
                        : `: ${lastResult.message}`}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  {lastResult.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-700" />
                  ) : (
                    <Clock className="mt-0.5 h-7 w-7 shrink-0 text-amber-700" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide opacity-80">
                        {lastResult.mode === 'salida'
                          ? lastResult.alreadyRegistered
                            ? 'Ya registró salida hoy con permiso aprobado'
                            : 'Salida autorizada y registrada'
                          : lastResult.alreadyRegistered
                            ? 'Ya tenía ingreso registrado hoy'
                            : 'Ingreso registrado correctamente'}
                      </span>
                      <span className="rounded-md bg-white/80 px-2.5 py-0.5 font-mono text-sm font-bold tabular-nums">
                        {formatTimeDisplay(lastResult.hora)}
                      </span>
                    </div>
                    <p className="mt-1 text-lg font-bold leading-snug sm:text-xl">
                      {lastResult.aprendiz?.nombre}
                    </p>
                    <p className="mt-1 text-xs font-medium opacity-85 sm:text-sm">
                      Doc. <span className="font-mono">{lastResult.aprendiz?.documento}</span> · Ficha{' '}
                      <span className="font-mono font-semibold">
                        {lastResult.aprendiz?.numero_ficha}
                      </span>
                      {lastResult.aprendiz?.programa_formativo
                        ? ` · ${lastResult.aprendiz.programa_formativo}`
                        : ''}
                    </p>
                    {lastResult.mode === 'salida' && lastResult.permiso && (
                      <p className="mt-2 rounded-lg bg-white/75 px-3 py-1.5 text-xs font-medium text-slate-800">
                        <span className="font-bold">Motivo:</span> {lastResult.permiso.motivo}
                        {lastResult.permiso.autorizado_por
                          ? ` · Autorizó: ${lastResult.permiso.autorizado_por}`
                          : ''}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Últimos ingresos del día */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Últimos ingresos de hoy</h3>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>

          {recentItems.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
              Aún no se han registrado ingresos hoy en portería.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{item.nombre}</p>
                    <p className="text-xs text-slate-500">
                      Doc. <span className="font-mono">{item.documento}</span> · Ficha{' '}
                      <span className="font-mono">{item.numero_ficha}</span>
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                    {formatTimeDisplay(item.hora_ingreso)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
