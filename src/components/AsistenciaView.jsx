import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Landmark,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { formatDateDisplay, getTodayLocalISO, normalizeSearchText } from '../utils/dateUtils.js';
import { exportAsistenciaCsv, exportAsistenciaXlsx } from '../utils/exportReport.js';
import AprendizCard from './AprendizCard.jsx';
import GestionarFichaModal from './GestionarFichaModal.jsx';
import StatsAndExportBar from './StatsAndExportBar.jsx';

export default function AsistenciaView({
  centros,
  selectedCentroId,
  onSelectCentro,
  fichas,
  selectedFicha,
  onSelectFicha,
  selectedDate,
  onSelectDate,
  aprendices,
  attendanceMap,
  excusasMap = {},
  savingMap,
  loadingData,
  onMarkStatus,
  onClearStatus,
  onUpdatePrograma,
  onFichaUpdated,
  onOpenExcusas,
  onFichaDeleted,
  onRefresh,
  onGoToImport,
  onGoToCentros,
  notify,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [editingPrograma, setEditingPrograma] = useState(false);
  const [programaDraft, setProgramaDraft] = useState('');
  const [savingPrograma, setSavingPrograma] = useState(false);
  const [isManageFichaOpen, setIsManageFichaOpen] = useState(false);
  const searchInputRef = useRef(null);

  const todayISO = getTodayLocalISO();
  const activeCentro = useMemo(
    () => centros.find((c) => String(c.id) === selectedCentroId) || null,
    [centros, selectedCentroId]
  );

  const activeFichaMeta = useMemo(
    () => fichas.find((f) => f.numero_ficha === selectedFicha) || null,
    [fichas, selectedFicha]
  );

  const activePrograma = useMemo(() => {
    if (activeFichaMeta?.programa_formativo) return activeFichaMeta.programa_formativo;
    const fromStudent = aprendices.find((a) => a.programa_formativo)?.programa_formativo;
    return fromStudent || '';
  }, [activeFichaMeta, aprendices]);

  const stats = useMemo(() => {
    let asistieron = 0;
    let tarde = 0;
    let faltas = 0;

    for (const aprendiz of aprendices) {
      const estado = attendanceMap[aprendiz.id]?.estado;
      if (estado === 'Asistió') asistieron += 1;
      else if (estado === 'Llegada tarde') tarde += 1;
      else if (estado === 'Falta') faltas += 1;
    }

    const total = aprendices.length;
    const pendientes = total - asistieron - tarde - faltas;
    return { total, asistieron, tarde, faltas, pendientes };
  }, [aprendices, attendanceMap]);

  const filteredAprendices = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchQuery);

    return aprendices.filter((aprendiz) => {
      if (statusFilter !== 'Todos') {
        const estado = attendanceMap[aprendiz.id]?.estado || 'Pendiente';
        if (statusFilter === 'Novedades') {
          if (estado !== 'Falta' && estado !== 'Llegada tarde') return false;
        } else if (estado !== statusFilter) {
          return false;
        }
      }

      if (!normalizedQuery) return true;
      const docMatch = String(aprendiz.documento ?? '').includes(normalizedQuery);
      if (docMatch) return true;
      const nameMatch = normalizeSearchText(aprendiz.nombre).includes(normalizedQuery);
      return nameMatch;
    });
  }, [aprendices, attendanceMap, searchQuery, statusFilter]);

  const handleClearSearch = () => {
    setSearchQuery('');
    searchInputRef.current?.focus();
  };

  const startEditPrograma = () => {
    setProgramaDraft(activePrograma);
    setEditingPrograma(true);
  };

  const handleSavePrograma = async (e) => {
    e.preventDefault();
    if (!selectedCentroId || !selectedFicha) return;
    setSavingPrograma(true);
    try {
      await onUpdatePrograma(programaDraft.trim());
      setEditingPrograma(false);
    } finally {
      setSavingPrograma(false);
    }
  };

  const handleExport = async (format) => {
    if (!selectedFicha || aprendices.length === 0) return;
    try {
      const params = {
        centroNombre: activeCentro?.nombre || 'Sin centro',
        numeroFicha: selectedFicha,
        programaFormativo: activePrograma || 'Sin definir',
        fecha: selectedDate,
        aprendices,
        attendanceMap,
        excusasMap,
      };
      let fileName = '';
      if (format === 'xlsx') {
        fileName = await exportAsistenciaXlsx(params);
      } else if (format === 'xlsx-novedades') {
        fileName = await exportAsistenciaXlsx(params, { onlyNovedades: true });
      } else {
        fileName = exportAsistenciaCsv(params);
      }
      notify({
        type: 'success',
        title: 'Reporte exportado',
        message: `Se descargó ${fileName}`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo exportar',
        message: err.message,
      });
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Filtros superiores: Centro, Ficha, Fecha y Programa Formativo */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          {/* Selector Centro */}
          <div className="md:col-span-4">
            <label
              htmlFor="filter-centro"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Centro de Formación
            </label>
            <select
              id="filter-centro"
              value={selectedCentroId}
              onChange={(e) => {
                onSelectCentro(e.target.value);
                setStatusFilter('Todos');
                setEditingPrograma(false);
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
            >
              <option value="">Selecciona un Centro...</option>
              {centros.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Selector Ficha (filtrado por Centro) */}
          <div className="md:col-span-4">
            <label
              htmlFor="filter-ficha"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Ficha
            </label>
            <select
              id="filter-ficha"
              value={selectedFicha}
              disabled={!selectedCentroId || fichas.length === 0}
              onChange={(e) => {
                onSelectFicha(e.target.value);
                setStatusFilter('Todos');
                setEditingPrograma(false);
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20 disabled:bg-slate-100 disabled:text-slate-400"
            >
              <option value="">
                {!selectedCentroId
                  ? 'Elige un centro...'
                  : fichas.length === 0
                    ? 'Sin fichas cargadas'
                    : 'Selecciona Ficha...'}
              </option>
              {fichas.map((f) => (
                <option key={f.numero_ficha} value={f.numero_ficha}>
                  {f.numero_ficha}
                  {f.programa_formativo ? ` · ${f.programa_formativo}` : ''} ({f.total_aprendices})
                </option>
              ))}
            </select>
          </div>

          {/* Selector Fecha + Actualizar */}
          <div className="md:col-span-4">
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="filter-fecha"
                className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
              >
                Fecha ({formatDateDisplay(selectedDate)})
              </label>
              {selectedDate !== todayISO && (
                <button
                  type="button"
                  onClick={() => onSelectDate(todayISO)}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Ir a hoy
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                id="filter-fecha"
                type="date"
                value={selectedDate}
                onChange={(e) => onSelectDate(e.target.value || todayISO)}
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
              />
              <button
                type="button"
                onClick={onRefresh}
                disabled={loadingData}
                aria-label="Actualizar datos"
                title="Actualizar desde Supabase"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingData ? 'animate-spin text-emerald-700' : ''}`}
                  strokeWidth={1.75}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Programa Formativo y Edición de Ficha */}
        {selectedFicha && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            {editingPrograma ? (
              <form onSubmit={handleSavePrograma} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={programaDraft}
                  onChange={(e) => setProgramaDraft(e.target.value)}
                  placeholder="Ej. Tecnólogo en Análisis y Desarrollo de Software"
                  aria-label="Nombre del Programa Formativo"
                  className="min-h-[40px] flex-1 rounded-lg border border-emerald-500 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:ring-2 focus:ring-emerald-700/20"
                  autoFocus
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={savingPrograma}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 sm:flex-none"
                  >
                    {savingPrograma ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" strokeWidth={2} />
                    )}
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingPrograma(false)}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 border-l-2 border-emerald-700 pl-2.5">
                  <span className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    Programa Formativo
                  </span>
                  <p className="truncate text-xs font-semibold text-slate-900 sm:text-sm">
                    {activePrograma || 'Sin nombre asignado'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={startEditPrograma}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{activePrograma ? 'Programa' : 'Asignar programa'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsManageFichaOpen(true)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 transition hover:bg-slate-100"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Editar / Borrar ficha</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Buscador fijo en la parte superior al hacer scroll */}
      <div className="sticky top-2 z-20">
        <div className="rounded-xl border border-slate-200 bg-white/95 p-1.5 shadow-md shadow-slate-900/10 backdrop-blur-md">
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
              strokeWidth={1.75}
            />
            <input
              ref={searchInputRef}
              type="text"
              inputMode="numeric"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar documento o nombre..."
              aria-label="Buscar aprendiz por documento o nombre"
              className="min-h-[46px] w-full rounded-lg bg-slate-50 py-2 pr-12 pl-10 text-base font-medium text-slate-950 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-700/20 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Limpiar búsqueda"
                className="absolute right-1.5 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-200/80 text-slate-700 transition hover:bg-slate-300"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            )}
          </div>
          {(searchQuery || statusFilter !== 'Todos') && selectedFicha && (
            <div className="mt-1.5 flex items-center justify-between px-2 pb-1 text-xs font-medium text-slate-500">
              <span>
                Mostrando <strong className="text-slate-900">{filteredAprendices.length}</strong> de{' '}
                {aprendices.length} aprendices
              </span>
              {statusFilter !== 'Todos' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('Todos')}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Filtro: {statusFilter} (Ver todos)
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Estadísticas y Exportación */}
      {selectedFicha && (
        <StatsAndExportBar
          stats={stats}
          statusFilter={statusFilter}
          onChangeStatusFilter={setStatusFilter}
          onExportXlsx={() => handleExport('xlsx')}
          onExportNovedadesXlsx={() => handleExport('xlsx-novedades')}
          onExportCsv={() => handleExport('csv')}
          disabled={aprendices.length === 0 || loadingData}
        />
      )}

      {/* Contenido principal: Lista de tarjetas o estados vacíos */}
      {!selectedCentroId ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
            <Landmark className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            {centros.length === 0
              ? 'Primero crea un Centro de Formación'
              : 'Selecciona un Centro de Formación'}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Las fichas de aprendices se organizan y filtran según el centro seleccionado.
          </p>
          <button
            type="button"
            onClick={onGoToCentros}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Ir a Centros de Formación
          </button>
        </div>
      ) : !selectedFicha ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
            <Upload className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            {fichas.length === 0
              ? 'Este centro aún no tiene fichas cargadas'
              : 'Selecciona una Ficha para tomar asistencia'}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {fichas.length === 0
              ? 'Importa el listado desde PDF, Excel, Word, CSV o registra aprendices.'
              : 'Elige una ficha en el selector superior para ver el listado de aprendices.'}
          </p>
          {fichas.length === 0 && (
            <button
              type="button"
              onClick={onGoToImport}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} />
              Cargar Ficha
            </button>
          )}
        </div>
      ) : loadingData ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white p-4">
              <div className="h-5 w-2/3 rounded bg-slate-200" />
              <div className="mt-2 h-4 w-1/3 rounded bg-slate-100" />
              <div className="mt-5 grid grid-cols-3 gap-2">
                <div className="h-12 rounded-lg bg-slate-100" />
                <div className="h-12 rounded-lg bg-slate-100" />
                <div className="h-12 rounded-lg bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredAprendices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
            <Users className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-800">
            No hay aprendices que coincidan con el filtro
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Prueba limpiar la búsqueda o cambiar el filtro de estado.
          </p>
          {(searchQuery || statusFilter !== 'Todos') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('Todos');
              }}
              className="mt-4 min-h-[40px] rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white"
            >
              Mostrar todos los aprendices
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredAprendices.map((aprendiz) => (
            <AprendizCard
              key={aprendiz.id}
              aprendiz={aprendiz}
              attendance={attendanceMap[aprendiz.id]}
              excusa={excusasMap[aprendiz.id]}
              savingStatus={savingMap[aprendiz.id]}
              onMarkStatus={onMarkStatus}
              onClearStatus={onClearStatus}
              onOpenExcusas={onOpenExcusas}
            />
          ))}
        </div>
      )}

      {isManageFichaOpen && selectedCentroId && selectedFicha && (
        <GestionarFichaModal
          centroId={selectedCentroId}
          numeroFicha={selectedFicha}
          programaFormativo={activePrograma}
          aprendices={aprendices}
          onClose={() => setIsManageFichaOpen(false)}
          onFichaUpdated={onFichaUpdated}
          onFichaDeleted={onFichaDeleted}
          notify={notify}
        />
      )}
    </div>
  );
}
