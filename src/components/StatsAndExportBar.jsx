import { Download, FileSpreadsheet, FileWarning } from 'lucide-react';

export default function StatsAndExportBar({
  stats,
  statusFilter,
  onChangeStatusFilter,
  onExportXlsx,
  onExportNovedadesXlsx,
  onExportCsv,
  disabled,
}) {
  const novedadesCount = stats.faltas + stats.tarde;

  const pills = [
    {
      key: 'Todos',
      label: 'Total',
      count: stats.total,
      dot: 'bg-slate-400',
      base: 'border-slate-200 bg-white text-slate-800',
      active: 'border-slate-900 bg-slate-900 text-white',
    },
    {
      key: 'Asistió',
      label: 'Asistieron',
      count: stats.asistieron,
      dot: 'bg-emerald-600',
      base: 'border-slate-200 bg-white text-slate-800',
      active: 'border-emerald-700 bg-emerald-700 text-white',
    },
    {
      key: 'Llegada tarde',
      label: 'Tarde',
      count: stats.tarde,
      dot: 'bg-amber-500',
      base: 'border-slate-200 bg-white text-slate-800',
      active: 'border-amber-500 bg-amber-500 text-slate-950',
    },
    {
      key: 'Falta',
      label: 'Faltas',
      count: stats.faltas,
      dot: 'bg-rose-600',
      base: 'border-slate-200 bg-white text-slate-800',
      active: 'border-rose-600 bg-rose-600 text-white',
    },
    {
      key: 'Novedades',
      label: 'Faltas/Tarde',
      count: novedadesCount,
      dot: 'bg-orange-500',
      base: 'border-slate-200 bg-white text-slate-800',
      active: 'border-orange-600 bg-orange-600 text-white',
    },
    {
      key: 'Pendiente',
      label: 'Pendientes',
      count: stats.pendientes,
      dot: 'bg-slate-300',
      base: 'border-slate-200 bg-white text-slate-700',
      active: 'border-slate-700 bg-slate-700 text-white',
    },
  ];

  return (
    <section
      aria-label="Resumen del día y exportación"
      className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4"
    >
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        {/* Estadísticas en tiempo real (con filtro rápido al tocar) */}
        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
          {pills.map((pill) => {
            const isActive = statusFilter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() =>
                  onChangeStatusFilter(isActive && pill.key !== 'Todos' ? 'Todos' : pill.key)
                }
                className={`flex flex-col items-center justify-center rounded-lg border px-2 py-2 transition sm:min-w-[88px] sm:flex-row sm:gap-2 sm:px-3 sm:py-1.5 ${
                  isActive ? pill.active : `${pill.base} hover:bg-slate-50`
                }`}
              >
                <span className="flex items-center gap-1.5 font-mono text-base leading-none font-bold tabular-nums sm:text-sm">
                  {!isActive && (
                    <span className={`h-1.5 w-1.5 rounded-full ${pill.dot}`} aria-hidden="true" />
                  )}
                  {pill.count}
                </span>
                <span className="mt-1 text-[10px] leading-none font-medium sm:mt-0 sm:text-xs">
                  {pill.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Botones de exportación a tabla Excel y CSV */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onExportXlsx}
            title="Descarga tabla Excel completa (Asistencia del Día + Faltas y Tarde + Resumen)"
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" strokeWidth={1.75} />
            <span>Excel Completo</span>
          </button>
          <button
            type="button"
            disabled={disabled || novedadesCount === 0}
            onClick={onExportNovedadesXlsx}
            title="Descarga tabla Excel únicamente con las faltas y llegadas tarde del día"
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-3 text-xs font-semibold text-rose-900 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
          >
            <FileWarning className="h-4 w-4 text-rose-600" strokeWidth={1.75} />
            <span>Faltas y Tarde ({novedadesCount})</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onExportCsv}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 text-slate-600" strokeWidth={1.75} />
            <span>CSV</span>
          </button>
        </div>
      </div>
    </section>
  );
}
