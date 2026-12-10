import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  SlidersHorizontal,
} from 'lucide-react';
import { signInAdmin } from '../services/attendanceService.js';

export default function AdminLoginView({
  isSupabaseReady,
  onOpenConfig,
  onLoginSuccess,
  onBackToAprendiz,
  notify,
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorInfo, setErrorInfo] = useState(null);
  const [showGuide, setShowGuide] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isSupabaseReady) {
      onOpenConfig();
      return;
    }

    setSubmitting(true);
    setErrorInfo(null);

    try {
      const session = await signInAdmin(email, password);
      notify({
        type: 'success',
        title: 'Sesión de administrador iniciada',
        message: session.email,
      });
      await onLoginSuccess(session);
    } catch (err) {
      const sqlHint =
        err.code === 'NOT_AUTHORIZED_ADMIN'
          ? `INSERT INTO public.administradores (email) VALUES ('${err.email || email.trim()}') ON CONFLICT DO NOTHING;`
          : '';
      setErrorInfo({ message: err.message, sqlHint });
      notify({
        type: 'error',
        title: 'No se pudo ingresar',
        message: err.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySqlHint = async () => {
    if (!errorInfo?.sqlHint) return;
    try {
      await navigator.clipboard.writeText(errorInfo.sqlHint);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
              <Lock className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-950">Acceso Administrador</h2>
              <p className="text-xs text-slate-500">
                Inicia sesión para gestionar centros, fichas y tomar asistencia.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="admin-email" className="mb-1 block text-xs font-semibold text-slate-700">
              Correo electrónico
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="instructor@sena.edu.co"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="mb-1 block text-xs font-semibold text-slate-700">
              Contraseña
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-10 pl-3.5 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute inset-y-0 right-1 flex items-center px-2.5 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          {errorInfo && (
            <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
              <p className="font-medium">{errorInfo.message}</p>
              {errorInfo.sqlHint && (
                <div className="space-y-1.5 rounded-md bg-slate-950 p-2.5 font-mono text-[11px] text-emerald-100">
                  <p className="break-all">{errorInfo.sqlHint}</p>
                  <button
                    type="button"
                    onClick={handleCopySqlHint}
                    className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] font-semibold text-white hover:bg-slate-700"
                  >
                    {copiedSql ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedSql ? 'Copiado' : 'Copiar SQL para autorizar'}
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Verificando...
              </>
            ) : (
              'Ingresar como Administrador'
            )}
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onBackToAprendiz}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            Volver a vista Aprendiz
          </button>

          <button
            type="button"
            onClick={onOpenConfig}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
            Configurar BD / SQL
          </button>
        </div>
      </section>

      {/* Guía rápida de creación de usuario admin en Supabase */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-700"
        >
          <span className="inline-flex items-center gap-1.5">
            <HelpCircle className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
            ¿Primera vez configurando el Administrador?
          </span>
          <span className="text-emerald-700">{showGuide ? 'Ocultar' : 'Ver pasos'}</span>
        </button>

        {showGuide && (
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-600">
            <li>
              Ejecuta el <strong>Script SQL de Migración</strong> actualizado en{' '}
              <strong>Supabase → SQL Editor</strong> (puedes copiarlo en <em>Configurar BD / SQL</em>).
            </li>
            <li>
              En <strong>Supabase → Authentication → Users → Add user</strong>, crea tu usuario
              administrador con correo y contraseña (activa <em>Auto Confirm User</em>).
            </li>
            <li>
              En <strong>SQL Editor</strong>, registra ese correo como administrador ejecutando:
              <code className="mt-1 block rounded bg-slate-100 p-2 font-mono text-[11px] text-slate-900">
                INSERT INTO public.administradores (email) VALUES (&apos;tu-correo@ejemplo.com&apos;) ON CONFLICT DO NOTHING;
              </code>
            </li>
          </ol>
        )}
      </section>
    </div>
  );
}
