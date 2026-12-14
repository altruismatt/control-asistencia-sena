import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, LogOut } from 'lucide-react';
import { updateUserPassword } from '../services/attendanceService.js';

export default function ResetPasswordView({
  userEmail = '',
  onCompleted,
  onCancel,
  notify,
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const passwordsMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (newPassword.length < 6) {
      setErrorMsg('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Las contraseñas no coinciden. Verifica ambos campos.');
      return;
    }

    setSubmitting(true);
    try {
      await updateUserPassword(newPassword);
      notify({
        type: 'success',
        title: 'Contraseña actualizada',
        message: 'Ya puedes usar tu nueva contraseña para ingresar.',
      });
      if (onCompleted) await onCompleted();
    } catch (err) {
      setErrorMsg(err.message);
      notify({
        type: 'error',
        title: 'No se pudo cambiar la contraseña',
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
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
            <KeyRound className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-950">Crear nueva contraseña</h2>
            <p className="truncate text-xs text-slate-500">
              {userEmail
                ? `Cuenta verificada: ${userEmail}`
                : 'Ingresa tu nueva contraseña para recuperar el acceso.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="reset-new-password"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Nueva contraseña
            </label>
            <div className="relative">
              <input
                id="reset-new-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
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

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Confirmar nueva contraseña
            </label>
            <input
              id="reset-confirm-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repite tu nueva contraseña"
              className={`min-h-[44px] w-full rounded-lg border bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:ring-2 ${
                passwordsMismatch
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-emerald-700 focus:ring-emerald-700/20'
              }`}
            />
            {passwordsMismatch && (
              <p className="mt-1 text-[11px] font-medium text-rose-700">
                Las contraseñas aún no coinciden.
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-900">
              {errorMsg}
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
                Guardando contraseña...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                Guardar nueva contraseña
              </>
            )}
          </button>
        </form>

        <div className="mt-4 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
            Cancelar y volver al inicio
          </button>
        </div>
      </section>
    </div>
  );
}
