import { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Eye,
  EyeOff,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import migrationSql from '../../supabase/migration.sql?raw';
import {
  clearManualSupabaseConfig,
  getSupabaseConfig,
  saveManualSupabaseConfig,
  testSupabaseConnection,
} from '../lib/supabaseClient.js';

export default function SupabaseConfigModal({ onClose, onConfigured, notify }) {
  const [configInfo, setConfigInfo] = useState(() => getSupabaseConfig());
  const [url, setUrl] = useState(() => configInfo.url || '');
  const [anonKey, setAnonKey] = useState(() => configInfo.anonKey || '');
  const [showKey, setShowKey] = useState(false);
  const [activeTab, setActiveTab] = useState('credentials');
  const [testing, setTesting] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [connectionReport, setConnectionReport] = useState(null);

  const handleSaveAndTest = async (e) => {
    e.preventDefault();
    setTesting(true);
    setConnectionReport(null);

    try {
      const result = await testSupabaseConnection(url, anonKey);
      const saved = saveManualSupabaseConfig(result.normalizedUrl || url, anonKey);
      setUrl(saved.url);
      setAnonKey(saved.anonKey);
      const updated = getSupabaseConfig();
      setConfigInfo(updated);
      setConnectionReport({
        ok: true,
        message:
          'Conexión exitosa: tablas (centros_formacion, aprendices, asistencias, administradores) y consulta segura verificadas.',
      });
      notify({
        type: 'success',
        title: 'Supabase conectado',
        message: 'Credenciales guardadas y tablas verificadas correctamente.',
      });
      onConfigured();
    } catch (err) {
      setConnectionReport({ ok: false, message: err.message });
      notify({
        type: 'error',
        title: 'No se pudo completar la verificación',
        message: err.message,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleResetToEnv = () => {
    clearManualSupabaseConfig();
    const updated = getSupabaseConfig();
    setConfigInfo(updated);
    setUrl(updated.url || '');
    setAnonKey(updated.anonKey || '');
    setConnectionReport(null);
    notify({
      type: 'info',
      title: 'Credenciales manuales limpiadas',
      message: updated.isConfigured
        ? 'Usando variables de entorno (.env).'
        : 'No hay variables de entorno configuradas.',
    });
    onConfigured();
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(migrationSql);
      setCopiedSql(true);
      notify({
        type: 'success',
        title: 'SQL copiado',
        message: 'Pégalo en el SQL Editor de tu proyecto en Supabase y ejecútalo.',
      });
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      notify({
        type: 'error',
        title: 'No se pudo copiar automáticamente',
        message: 'Selecciona y copia el script SQL manualmente.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supabase-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
              <Database className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 id="supabase-modal-title" className="text-base font-bold text-slate-950">
                Configuración de Supabase
              </h2>
              <p className="text-xs text-slate-500">
                Fuente actual:{' '}
                <span className="font-semibold text-slate-700">
                  {configInfo.source === 'manual'
                    ? 'Credenciales manuales (navegador)'
                    : configInfo.source === 'env'
                      ? 'Variables de entorno (.env)'
                      : 'Sin configurar'}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label="Cerrar configuración"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('credentials')}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'credentials'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Credenciales
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sql')}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'sql'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Script SQL de Migración
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'credentials' ? (
            <form onSubmit={handleSaveAndTest} className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
                Usa el <strong>Project URL</strong> (<code className="rounded bg-slate-200 px-1 py-0.5 font-mono text-slate-900">https://tuproyecto.supabase.co</code>, sin <code className="rounded bg-slate-200 px-1 py-0.5 font-mono text-slate-900">/rest/v1</code>) y tu clave pública (<code className="rounded bg-slate-200 px-1 py-0.5 font-mono text-slate-900">Publishable key</code> o <code className="rounded bg-slate-200 px-1 py-0.5 font-mono text-slate-900">anon public</code>).
              </div>

              <div>
                <label
                  htmlFor="supabase-url-input"
                  className="mb-1.5 block text-sm font-semibold text-slate-800"
                >
                  Project URL (VITE_SUPABASE_URL)
                </label>
                <input
                  id="supabase-url-input"
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://tuproyecto.supabase.co"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
                />
              </div>

              <div>
                <label
                  htmlFor="supabase-key-input"
                  className="mb-1.5 block text-sm font-semibold text-slate-800"
                >
                  Publishable / Anon Key (VITE_SUPABASE_ANON_KEY)
                </label>
                <div className="relative">
                  <input
                    id="supabase-key-input"
                    type={showKey ? 'text' : 'password'}
                    required
                    value={anonKey}
                    onChange={(e) => setAnonKey(e.target.value)}
                    placeholder="sb_publishable_... o eyJhbGciOi..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-11 pl-3.5 font-mono text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    className="absolute inset-y-0 right-1 flex items-center px-2.5 text-slate-500 hover:text-slate-800"
                    aria-label={showKey ? 'Ocultar clave' : 'Mostrar clave'}
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              {connectionReport && (
                <div
                  className={`rounded-xl border p-3.5 text-xs font-medium ${
                    connectionReport.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  {connectionReport.message}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
                {configInfo.source === 'manual' ? (
                  <button
                    type="button"
                    onClick={handleResetToEnv}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                    Usar .env por defecto
                  </button>
                ) : (
                  <div />
                )}

                <button
                  type="submit"
                  disabled={testing}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  {testing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verificando conexión...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" strokeWidth={2} />
                      Probar y Guardar
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs leading-relaxed text-slate-600">
                  Ejecuta este script idempotente en <strong>Supabase → SQL Editor</strong> para crear las tablas o migrar tu base de datos actual.
                </p>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  {copiedSql ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" strokeWidth={2} />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" strokeWidth={1.75} />
                      Copiar SQL
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-[46vh] overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-100">
                <code>{migrationSql}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
