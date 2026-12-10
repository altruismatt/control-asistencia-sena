import { AlertCircle, Check, Info, X } from 'lucide-react';

const VARIANT_STYLES = {
  success: {
    container: 'border-emerald-200 bg-white text-slate-900 shadow-slate-900/10',
    accent: 'bg-emerald-600',
    iconWrap: 'bg-emerald-50 text-emerald-700',
    icon: Check,
  },
  error: {
    container: 'border-rose-200 bg-white text-slate-900 shadow-slate-900/10',
    accent: 'bg-rose-600',
    iconWrap: 'bg-rose-50 text-rose-700',
    icon: AlertCircle,
  },
  warning: {
    container: 'border-amber-200 bg-white text-slate-900 shadow-slate-900/10',
    accent: 'bg-amber-500',
    iconWrap: 'bg-amber-50 text-amber-800',
    icon: AlertCircle,
  },
  info: {
    container: 'border-slate-200 bg-white text-slate-900 shadow-slate-900/10',
    accent: 'bg-slate-700',
    iconWrap: 'bg-slate-100 text-slate-700',
    icon: Info,
  },
};

export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notificaciones"
      className="pointer-events-none fixed inset-x-3 top-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:top-20 sm:right-5 sm:w-96"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.type] || VARIANT_STYLES.info;
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-xl border py-3 pr-3 pl-4 shadow-lg transition-all ${style.container}`}
          >
            <span className={`absolute inset-y-0 left-0 w-1 ${style.accent}`} aria-hidden="true" />
            <div className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${style.iconWrap}`}>
              <Icon className="h-4 w-4" strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              {toast.title && (
                <p className="text-sm font-semibold leading-snug text-slate-950">{toast.title}</p>
              )}
              {toast.message && (
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Cerrar notificación"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
