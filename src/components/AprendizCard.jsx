import { Check, Clock3, DoorOpen, FileText, Loader2, Undo2, X } from 'lucide-react';
import { formatTimeDisplay } from '../utils/dateUtils.js';

const EXCUSA_PILL_STYLE = {
  Pendiente: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
  Aprobada: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
  Denegada: 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100',
};

const STATUS_ACTIONS = [
  {
    value: 'Asistió',
    label: 'Asistió',
    icon: Check,
    activeClass: 'border-emerald-700 bg-emerald-700 text-white shadow-xs',
    idleClass:
      'border-slate-200 bg-slate-50 text-slate-800 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-900',
  },
  {
    value: 'Llegada tarde',
    label: 'Llegada tarde',
    icon: Clock3,
    activeClass: 'border-amber-500 bg-amber-500 text-slate-950 shadow-xs',
    idleClass:
      'border-slate-200 bg-slate-50 text-slate-800 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-950',
  },
  {
    value: 'Falta',
    label: 'Falta',
    icon: X,
    activeClass: 'border-rose-600 bg-rose-600 text-white shadow-xs',
    idleClass:
      'border-slate-200 bg-slate-50 text-slate-800 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-900',
  },
];

const STATUS_DOT = {
  Asistió: {
    wrap: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  'Llegada tarde': {
    wrap: 'bg-amber-50 text-amber-950 border-amber-200',
    dot: 'bg-amber-500',
  },
  Falta: {
    wrap: 'bg-rose-50 text-rose-900 border-rose-200',
    dot: 'bg-rose-600',
  },
};

export default function AprendizCard({
  aprendiz,
  attendance,
  excusa,
  porteria,
  savingStatus,
  onMarkStatus,
  onClearStatus,
  onOpenExcusas,
}) {
  const currentStatus = attendance?.estado || null;
  const formattedTime = attendance?.hora_registro
    ? formatTimeDisplay(attendance.hora_registro)
    : null;
  const porteriaTime = porteria?.hora_ingreso
    ? formatTimeDisplay(porteria.hora_ingreso)
    : null;
  const isBusy = Boolean(savingStatus);
  const badgeStyle = currentStatus ? STATUS_DOT[currentStatus] : null;
  const excusaPillClass = excusa?.estado ? EXCUSA_PILL_STYLE[excusa.estado] : null;

  return (
    <article
      className={`rounded-xl border bg-white p-3.5 transition sm:p-4 ${
        currentStatus === 'Asistió'
          ? 'border-emerald-300/80'
          : currentStatus === 'Llegada tarde'
            ? 'border-amber-300/90'
            : currentStatus === 'Falta'
              ? 'border-rose-300/90'
              : 'border-slate-200'
      }`}
    >
      {/* Cabecera de la tarjeta */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] leading-snug font-semibold text-slate-950 sm:text-base">
            {aprendiz.nombre}
          </h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs font-medium text-slate-500 tabular-nums">
              Doc. {aprendiz.documento}
            </p>
            {porteriaTime && (
              <span
                title={`Ingreso en ${porteria?.punto_acceso || 'Portería'} a las ${porteriaTime}`}
                className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800 tabular-nums"
              >
                <DoorOpen className="h-3 w-3" strokeWidth={1.75} />
                Portería · {porteriaTime}
              </span>
            )}
            {excusa && excusaPillClass && (
              <button
                type="button"
                onClick={onOpenExcusas}
                title={excusa.motivo}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${excusaPillClass}`}
              >
                <FileText className="h-3 w-3" strokeWidth={1.75} />
                Excusa: {excusa.estado}
              </button>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {currentStatus && badgeStyle ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold tabular-nums ${badgeStyle.wrap}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${badgeStyle.dot}`} aria-hidden="true" />
              <span>{currentStatus}</span>
              {formattedTime && (
                <>
                  <span aria-hidden="true" className="opacity-50">·</span>
                  <span>{formattedTime}</span>
                </>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-300" aria-hidden="true" />
              Pendiente
            </span>
          )}

          {currentStatus && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onClearStatus(aprendiz)}
              title="Quitar marca (volver a Pendiente)"
              aria-label={`Quitar marca de ${aprendiz.nombre}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {/* Botones táctiles grandes de un toque */}
      <div className="grid grid-cols-3 gap-2">
        {STATUS_ACTIONS.map((action) => {
          const Icon = action.icon;
          const isActive = currentStatus === action.value;
          const isSavingThis = savingStatus === action.value;

          return (
            <button
              key={action.value}
              type="button"
              disabled={isBusy}
              onClick={() => onMarkStatus(aprendiz, action.value)}
              aria-pressed={isActive}
              className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-center text-xs font-semibold transition active:scale-[0.98] disabled:cursor-wait sm:text-[13px] ${
                isActive ? action.activeClass : action.idleClass
              }`}
            >
              {isSavingThis ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={1.75} />
              ) : (
                <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
              )}
              <span className="leading-tight">{action.label}</span>
            </button>
          );
        })}
      </div>
    </article>
  );
}
