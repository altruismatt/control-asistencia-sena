import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  DoorOpen,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { fetchReportePorteriaByFecha } from '../services/attendanceService.js';
import {
  formatDateDisplay,
  formatTimeDisplay,
  getTodayLocalISO,
  normalizeSearchText,
} from '../utils/dateUtils.js';
import { exportPorteriaCsv, exportPorteriaXlsx } from '../utils/exportReport.js';

export default function ReportePorteriaView({ sedes = [], notify }) {
  const todayISO = getTodayLocalISO();
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [registros, setRegistros] = useState([]);
  const [loading, setLoading] = useState(false);

  const [selectedPunto, setSelectedPunto] = useState('ALL');
  const [selectedFicha, setSelectedFicha] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedFichas, setCollapsedFichas] = useState({});
  const [exporting, setExporting] = useState(false);

  const loadReporte = useCallback(
    async (fecha) => {
      setLoading(true);
      try {
        const list = await fetchReportePorteriaByFecha(fecha);
        setRegistros(list);
      } catch (err) {
        notify({
          type: 'error',
          title: 'Error al cargar Reporte Portería',
          message: err.message,
        });
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadReporte(selectedDate);
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedDate, loadReporte]);

  const puntosDisponibles = useMemo(() => {
    const set = new Set();
    for (const s of sedes) {
      if (s?.nombre) set.add(`Portería ${s.nombre}`);
    }
    for (const r of registros) {
      if (r.punto_acceso) set.add(r.punto_acceso);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [sedes, registros]);

  const fichasDisponibles = useMemo(() => {
    const map = new Map();
    for (const r of registros) {
      if (selectedPunto !== 'ALL' && r.punto_acceso !== selectedPunto) continue;
      const existing = map.get(r.numero_ficha);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(r.numero_ficha, {
          numero_ficha: r.numero_ficha,
          programa_formativo: r.programa_formativo,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.numero_ficha.localeCompare(b.numero_ficha, 'es', { numeric: true })
    );
  }, [registros, selectedPunto]);

  const filteredRegistros = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    return registros.filter((r) => {
      if (selectedPunto !== 'ALL' && r.punto_acceso !== selectedPunto) return false;
      if (selectedFicha !== 'ALL' && r.numero_ficha !== selectedFicha) return false;
      if (!q) return true;
      return (
        String(r.documento ?? '').includes(q) ||
        normalizeSearchText(r.nombre).includes(q) ||
        normalizeSearchText(r.numero_ficha).includes(q) ||
        normalizeSearchText(r.punto_acceso).includes(q)
      );
    });
  }, [registros, selectedPunto, selectedFicha, searchQuery]);

  const groupedByFicha = useMemo(() => {
    const map = new Map();
    for (const r of filteredRegistros) {
      const existing = map.get(r.numero_ficha);
      if (existing) {
        existing.items.push(r);
        if (!existing.programa_formativo && r.programa_formativo) {
          existing.programa_formativo = r.programa_formativo;
        }
      } else {
        map.set(r.numero_ficha, {
          numero_ficha: r.numero_ficha,
          programa_formativo: r.programa_formativo,
          items: [r],
        });
      }
    }

    return Array.from(map.values())
      .map((group) => ({
        ...group,
        items: [...group.items].sort((a, b) =>
          String(a.hora_ingreso ?? '').localeCompare(String(b.hora_ingreso ?? ''))
        ),
      }))
      .sort((a, b) => a.numero_ficha.localeCompare(b.numero_ficha, 'es', { numeric: true }));
  }, [filteredRegistros]);

  const toggleFichaCollapse = (ficha) => {
    setCollapsedFichas((prev) => ({ ...prev, [ficha]: !prev[ficha] }));
  };

  const handleExport = async (format, specificGroup = null) => {
    const targetRegistros = specificGroup ? specificGroup.items : filteredRegistros;
    if (targetRegistros.length === 0) return;

    setExporting(true);
    try {
      const params = {
        fecha: selectedDate,
        registros: targetRegistros,
        fichaLabel: specificGroup
          ? specificGroup.numero_ficha
          : selectedFicha !== 'ALL'
            ? selectedFicha
            : '',
        puntoAccesoLabel: selectedPunto !== 'ALL' ? selectedPunto : '',
      };

      const fileName =
        format === 'xlsx' ? await exportPorteriaXlsx(params) : exportPorteriaCsv(params);

      notify({
        type: 'success',
        title: 'Reporte descargado',
        message: fileName,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo exportar',
        message: err.message,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabecera y filtros */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700">
              <DoorOpen className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-950 sm:text-lg">Reporte Portería</h2>
              <p className="text-xs text-slate-500">
                Ingresos registrados desde portería agrupados por ficha, listos para revisar y
                exportar en Excel o CSV.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadReporte(selectedDate)}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-emerald-700' : ''}`} />
            Actualizar
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          {/* Fecha */}
          <div className="md:col-span-4">
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="porteria-filter-fecha"
                className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
              >
                Fecha ({formatDateDisplay(selectedDate)})
              </label>
              {selectedDate !== todayISO && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(todayISO);
                    setSelectedPunto('ALL');
                    setSelectedFicha('ALL');
                  }}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Ir a hoy
                </button>
              )}
            </div>
            <input
              id="porteria-filter-fecha"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value || todayISO);
                setSelectedPunto('ALL');
                setSelectedFicha('ALL');
              }}
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-700"
            />
          </div>

          {/* Portería / Sede */}
          <div className="md:col-span-4">
            <label
              htmlFor="porteria-filter-punto"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Sede / Portería
            </label>
            <select
              id="porteria-filter-punto"
              value={selectedPunto}
              onChange={(e) => {
                setSelectedPunto(e.target.value);
                setSelectedFicha('ALL');
              }}
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-700"
            >
              <option value="ALL">Todas las porterías</option>
              {puntosDisponibles.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {/* Ficha */}
          <div className="md:col-span-4">
            <label
              htmlFor="porteria-filter-ficha"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Ficha
            </label>
            <select
              id="porteria-filter-ficha"
              value={selectedFicha}
              onChange={(e) => setSelectedFicha(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-700"
            >
              <option value="ALL">Todas las fichas ({fichasDisponibles.length})</option>
              {fichasDisponibles.map((f) => (
                <option key={f.numero_ficha} value={f.numero_ficha}>
                  {f.numero_ficha} ({f.count})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Buscador */}
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            strokeWidth={1.75}
          />
          <input
            type="text"
            inputMode="numeric"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por documento, nombre o ficha..."
            aria-label="Buscar en reporte de portería"
            className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:bg-white focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </section>

      {/* Estadísticas y botones de descarga */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
              Total Ingresos
            </p>
            <p className="text-lg font-bold leading-tight text-emerald-950 tabular-nums">
              {filteredRegistros.length}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
              Fichas con ingreso
            </p>
            <p className="text-lg font-bold leading-tight text-slate-900 tabular-nums">
              {groupedByFicha.length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredRegistros.length === 0 || exporting}
            onClick={() => handleExport('xlsx')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
            )}
            Descargar Excel (.xlsx)
          </button>

          <button
            type="button"
            disabled={filteredRegistros.length === 0 || exporting}
            onClick={() => handleExport('csv')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" strokeWidth={1.75} />
            CSV
          </button>
        </div>
      </section>

      {/* Listado separado por Fichas */}
      {loading ? (
        <div className="flex min-h-[200px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
          Cargando ingresos de portería...
        </div>
      ) : groupedByFicha.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
            <Users className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <p className="mt-2.5 text-sm font-semibold text-slate-800">
            No hay ingresos registrados en portería para esta fecha
          </p>
          <p className="mt-1 text-xs text-slate-500">
            A medida que los vigilantes registren documentos desde el enlace de Portería, aparecerán
            aquí separados por ficha.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByFicha.map((group) => {
            const isCollapsed = Boolean(collapsedFichas[group.numero_ficha]);
            return (
              <section
                key={group.numero_ficha}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {/* Cabecera de Ficha */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleFichaCollapse(group.numero_ficha)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-950">
                          Ficha {group.numero_ficha}
                        </span>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums">
                          {group.items.length}{' '}
                          {group.items.length === 1 ? 'ingreso' : 'ingresos'}
                        </span>
                      </div>
                      {group.programa_formativo && (
                        <p className="truncate text-xs text-slate-500">
                          {group.programa_formativo}
                        </p>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={exporting}
                    onClick={() => handleExport('xlsx', group)}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Excel ficha
                  </button>
                </div>

                {/* Lista de aprendices que ingresaron en esta ficha */}
                {!isCollapsed && (
                  <>
                    {/* Vista móvil */}
                    <ul className="divide-y divide-slate-100 md:hidden">
                      {group.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {item.nombre}
                            </p>
                            <p className="text-xs text-slate-500">
                              Doc. <span className="font-mono">{item.documento}</span> ·{' '}
                              {item.punto_acceso}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md border border-sky-200 bg-sky-50 px-2 py-1 font-mono text-xs font-semibold text-sky-900 tabular-nums">
                            {formatTimeDisplay(item.hora_ingreso)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {/* Vista escritorio */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-100 bg-white text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                          <tr>
                            <th className="px-4 py-2.5">#</th>
                            <th className="px-4 py-2.5">Documento</th>
                            <th className="px-4 py-2.5">Aprendiz</th>
                            <th className="px-4 py-2.5">Sede / Portería</th>
                            <th className="px-4 py-2.5 text-right">Hora de Ingreso</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {group.items.map((item, idx) => (
                            <tr key={item.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5 text-xs text-slate-400 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                                {item.documento}
                              </td>
                              <td className="px-4 py-2.5 font-semibold text-slate-900">
                                {item.nombre}
                              </td>
                              <td className="px-4 py-2.5 text-xs text-slate-600">
                                {item.punto_acceso}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <span className="inline-flex rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-xs font-semibold text-sky-900 tabular-nums">
                                  {formatTimeDisplay(item.hora_ingreso)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
