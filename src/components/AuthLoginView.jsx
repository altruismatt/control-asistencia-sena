import { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  MailCheck,
  Search,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react';
import {
  requestPasswordReset,
  signInUser,
  signUpUser,
} from '../services/attendanceService.js';

export default function AuthLoginView({
  isSupabaseReady,
  initialMode = 'login',
  initialFeedback = null,
  onClearInitialFeedback,
  onOpenConfig,
  onAuthSuccess,
  onOpenQuickLookup,
  notify,
}) {
  const [mode, setMode] = useState(() => initialMode); // 'login' | 'signup' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [documento, setDocumento] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(() => initialFeedback);
  const [showGuide, setShowGuide] = useState(false);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setFeedback(null);
    if (onClearInitialFeedback) onClearInitialFeedback();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isSupabaseReady) {
      onOpenConfig();
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    if (onClearInitialFeedback) onClearInitialFeedback();

    try {
      if (mode === 'forgot') {
        const res = await requestPasswordReset(email);
        const successMsg = `Te enviamos un correo de recuperación a ${res.email}. Abre tu bandeja (o carpeta Spam) y toca el enlace para crear una contraseña nueva.`;
        setFeedback({
          type: 'success',
          message: successMsg,
        });
        notify({
          type: 'success',
          title: 'Correo de recuperación enviado',
          message: `Revisa la bandeja de ${res.email}.`,
        });
      } else if (mode === 'login') {
        const profile = await signInUser(email, password);
        notify({
          type: 'success',
          title: `Bienvenido (${profile.rol})`,
          message: profile.email,
        });
        onAuthSuccess(profile);
      } else {
        const res = await signUpUser({ email, password, nombre, documento });
        if (res.needsEmailConfirmation) {
          setFeedback({
            type: 'info',
            message: `Cuenta creada para ${res.email}. Revisa tu correo para confirmarla (o confírmala en Supabase Authentication → Users) y luego inicia sesión.`,
          });
          setMode('login');
          notify({
            type: 'info',
            title: 'Confirma tu correo',
            message: 'Revisa tu bandeja de entrada para activar la cuenta.',
          });
        } else {
          notify({
            type: 'success',
            title: `Cuenta creada (${res.profile.rol})`,
            message: res.profile.email,
          });
          onAuthSuccess(res.profile);
        }
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
      notify({
        type: 'error',
        title:
          mode === 'forgot'
            ? 'No se pudo enviar el enlace'
            : mode === 'login'
              ? 'No se pudo iniciar sesión'
              : 'Error al registrarse',
        message: err.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            {mode === 'forgot' ? (
              <KeyRound className="h-4 w-4 text-emerald-700" strokeWidth={1.75} />
            ) : (
              <Lock className="h-4 w-4" strokeWidth={1.75} />
            )}
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              {mode === 'forgot' ? 'Recuperar Contraseña' : 'Iniciar Sesión'}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'forgot'
                ? 'Te enviaremos un enlace seguro a tu correo electrónico para restablecerla.'
                : 'Accede según tu rol asignado: Superadmin, Administrador o Aprendiz.'}
            </p>
          </div>
        </div>

        {/* Selector Login / Crear Cuenta */}
        {mode !== 'forgot' && (
          <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`min-h-[38px] rounded-md text-xs font-semibold transition ${
                mode === 'login'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ingresar
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition ${
                mode === 'signup'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Crear cuenta
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold text-slate-700">
              Correo electrónico
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@sena.edu.co"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="auth-password" className="text-xs font-semibold text-slate-700">
                  Contraseña
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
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
          )}

          {mode === 'signup' && (
            <>
              <div>
                <label htmlFor="auth-nombre" className="mb-1 block text-xs font-semibold text-slate-700">
                  Nombre completo (opcional)
                </label>
                <input
                  id="auth-nombre"
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ana María Gómez"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
                />
              </div>
              <div>
                <label htmlFor="auth-documento" className="mb-1 block text-xs font-semibold text-slate-700">
                  Documento (opcional, si eres aprendiz)
                </label>
                <input
                  id="auth-documento"
                  type="text"
                  inputMode="numeric"
                  value={documento}
                  onChange={(e) => setDocumento(e.target.value.replace(/\D/g, ''))}
                  placeholder="1002345678"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
                />
              </div>
              <p className="rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
                Las cuentas nuevas entran con rol <strong>Aprendiz</strong> (solo lectura), a menos que el Superadministrador ya haya asignado otro rol a tu correo.
              </p>
            </>
          )}

          {mode === 'forgot' && (
            <p className="rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
              Al hacer clic en el enlace que llega a tu correo volverás automáticamente a esta pantalla para definir una contraseña nueva.
            </p>
          )}

          {feedback && (
            <div
              className={`rounded-lg border p-3 text-xs font-medium ${
                feedback.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-900'
                  : feedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-sky-200 bg-sky-50 text-sky-900'
              }`}
            >
              {feedback.message}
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
                {mode === 'forgot'
                  ? 'Enviando enlace...'
                  : mode === 'login'
                    ? 'Validando acceso...'
                    : 'Creando cuenta...'}
              </>
            ) : mode === 'forgot' ? (
              <>
                <MailCheck className="h-4 w-4" strokeWidth={1.75} />
                Enviar enlace de recuperación
              </>
            ) : mode === 'login' ? (
              'Entrar'
            ) : (
              'Crear cuenta'
            )}
          </button>

          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              Volver a iniciar sesión
            </button>
          )}
        </form>

        {/* Acceso rápido de consulta para aprendiz sin cuenta + config BD */}
        <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3.5">
          <button
            type="button"
            onClick={onOpenQuickLookup}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
          >
            <Search className="h-3.5 w-3.5 text-slate-600" strokeWidth={1.75} />
            Soy aprendiz y quiero consultar solo con mi documento
          </button>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onOpenConfig}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
              Configurar BD / SQL
            </button>
          </div>
        </div>
      </section>

      {/* Guía primer Superadministrador */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-700"
        >
          <span className="inline-flex items-center gap-1.5">
            <HelpCircle className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
            ¿Cómo activar el primer Superadministrador (quien da permisos)?
          </span>
          <span className="text-emerald-700">{showGuide ? 'Ocultar' : 'Ver pasos'}</span>
        </button>

        {showGuide && (
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-600">
            <li>
              Ejecuta el <strong>Script SQL de Migración</strong> actualizado en{' '}
              <strong>Supabase → SQL Editor</strong> (cópialo en <em>Configurar BD / SQL</em>).
            </li>
            <li>
              Crea tu usuario aquí en <strong>Crear cuenta</strong> (o en{' '}
              <strong>Supabase → Authentication → Users</strong>).
            </li>
            <li>
              En <strong>SQL Editor</strong>, asígnate el rol <code>superadmin</code> una sola vez:
              <code className="mt-1 block rounded bg-slate-100 p-2 font-mono text-[11px] text-slate-900">
                INSERT INTO public.perfiles_usuarios (email, rol) VALUES (&apos;tu-correo@ejemplo.com&apos;, &apos;superadmin&apos;) ON CONFLICT (email) DO UPDATE SET rol = &apos;superadmin&apos;;
              </code>
            </li>
            <li>
              Al iniciar sesión se abrirá la pestaña <strong>Permisos</strong>, donde podrás dar o quitar roles a los demás usuarios sin tocar SQL.
            </li>
          </ol>
        )}
      </section>
    </div>
  );
}
