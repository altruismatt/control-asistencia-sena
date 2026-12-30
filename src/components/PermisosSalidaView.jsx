import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  DoorOpen,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  Loader2,
  LogOut,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  createPermisoSalidaAdmin,
  deletePermisoSalida,
  fetchPermisosSalidaAdmin,
  getPermisoSalidaSignedUrl,
  revisarPermisoSalida,
  searchAprendicesQuick,
  validateExcusaFile,
} from '../services/attendanceService.js';
import {
  formatDateDisplay,
  formatTimeDisplay,
  getTodayLocalISO,
  normalizeSearchText,
} from '../utils/dateUtils.js';
import { exportPermisosSalidaCsv, exportPermisosSalidaXlsx } from '../utils/exportReport.js';

const ESTADO_META = {
  Pendiente: {
    badge: 'border-amber-200 bg-amber-50 text-amber-900',
    icon: Clock,
  },
  Aprobado: {
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    icon: CheckCircle2,
  },
  Denegado: {
    badge: 'border-rose-200 bg-rose-50 text-rose-900',
    icon: XCircle,
  },
};

export default function PermisosSalidaView({ reviewerEmail, onPermisosChanged, notify }) {
  const todayISO = getTodayLocalISO();
  const [permisos, setPermisos] = useState([]);
  const [loading, setLoading] = useState(false);

  const [filterDate, setFilterDate] = useState(todayISO);
  const [filterEstado, setFilterEstado] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');

  // Formulario para subir permiso directamente desde Admin
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentResults, setStudentResults] = useState([]);
  const [searchingStudents, setSearchingStudents] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);

  const [newFecha, setNewFecha] = useState(todayISO);
  const [newHora, setNewHora] = useState('');
  const [newMotivo, setNewMotivo] = useState('');
  const [newEstado, setNewEstado] = useState('Aprobado');
  const [newFile, setNewFile] = useState(null);
  const [creating, setCreating] = useState(false);
  const fileInputRef = useRef(null);

  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [openingFileId, setOpeningFileId] = useState(null);
  const [exporting, setExporting] = useState(false);

  const loadPermisos = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchPermisosSalidaAdmin({
        fecha: filterDate,
        estado: filterEstado,
      });
      setPermisos(list);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al cargar permisos de salida',
        message: err.message,
      });
    } finally {
      setLoading(false);
    }
  }, [filterDate, filterEstado, notify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadPermisos();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadPermisos]);

  // Búsqueda de aprendiz para el formulario de creación
  useEffect(() => {
    if (!showCreateForm || selectedStudent) {
      setStudentResults([]);
      return undefined;
    }
    const clean = studentSearch.trim();
    if (clean.length < 2) {
      setStudentResults([]);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearchingStudents(true);
      try {
        const res = await searchAprendicesQuick(clean, 10);
        if (active) setStudentResults(res);
      } catch {
        if (active) setStudentResults([]);
      } finally {
        if (active) setSearchingStudents(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [studentSearch, showCreateForm, selectedStudent]);

  const filteredPermisos = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    if (!q) return permisos;
    return permisos.filter(
      (p) =>
        String(p.documento ?? '').includes(q) ||
        normalizeSearchText(p.nombre).includes(q) ||
        normalizeSearchText(p.numero_ficha).includes(q) ||
        normalizeSearchText(p.motivo).includes(q)
    );
  }, [permisos, searchQuery]);

  const stats = useMemo(() => {
    let pendientes = 0;
    let aprobados = 0;
    let salieron = 0;
    for (const p of filteredPermisos) {
      if (p.estado === 'Pendiente') pendientes += 1;
      if (p.estado === 'Aprobado') aprobados += 1;
      if (p.hora_salida_real) salieron += 1;
    }
    return { total: filteredPermisos.length, pendientes, aprobados, salieron };
  }, [filteredPermisos]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setNewFile(null);
      return;
    }
    try {
      validateExcusaFile(file);
      setNewFile(file);
    } catch (err) {
      setNewFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      notify({ type: 'warning', title: 'Archivo no válido', message: err.message });
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!selectedStudent) {
      notify({
        type: 'warning',
        title: 'Selecciona un aprendiz',
        message: 'Busca y selecciona el aprendiz al que corresponde el permiso de salida.',
      });
      return;
    }

    setCreating(true);
    try {
      await createPermisoSalidaAdmin({
        aprendizId: selectedStudent.id,
        documento: selectedStudent.documento,
        fecha: newFecha || todayISO,
        horaSalida: newHora,
        motivo: newMotivo,
        estado: newEstado,
        autorizadoPor: reviewerEmail,
        file: newFile,
      });

      setSelectedStudent(null);
      setStudentSearch('');
      setNewMotivo('');
      setNewHora('');
      setNewFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowCreateForm(false);

      notify({
        type: 'success',
        title: 'Permiso de salida guardado',
        message: `Registrado para ${selectedStudent.nombre} (${newEstado}).`,
      });
      await loadPermisos();
      onPermisosChanged?.();
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo guardar el permiso',
        message: err.message,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleReview = async (permiso, nextEstado) => {
    setBusyId(permiso.id);
    try {
      const updated = await revisarPermisoSalida({
        permisoId: permiso.id,
        estado: nextEstado,
        autorizadoPor: reviewerEmail,
      });
      setPermisos((prev) =>
        prev.map((item) => (item.id === permiso.id ? { ...item, ...updated } : item))
      );
      notify({
        type: 'success',
        title: `Permiso ${nextEstado.toLowerCase()}`,
        message: `${permiso.nombre} · Ficha ${permiso.numero_ficha}`,
      });
      onPermisosChanged?.();
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo actualizar',
        message: err.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenSupport = async (permiso) => {
    if (!permiso.archivo_path) return;
    setOpeningFileId(permiso.id);
    try {
      const url = await getPermisoSalidaSignedUrl(permiso.archivo_path);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo abrir el soporte',
        message: err.message,
      });
    } finally {
      setOpeningFileId(null);
    }
  };

  const handleDelete = async (permiso) => {
    setBusyId(permiso.id);
    try {
      await deletePermisoSalida({
        permisoId: permiso.id,
        archivoPath: permiso.archivo_path || '',
      });
      setPermisos((prev) => prev.filter((item) => item.id !== permiso.id));
      setConfirmDeleteId(null);
      notify({ type: 'info', title: 'Permiso eliminado', message: 'El registro fue eliminado.' });
      onPermisosChanged?.();
    } catch (err) {
      notify({ type: 'error', title: 'No se pudo eliminar', message: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async (format) => {
    if (filteredPermisos.length === 0) return;
    setExporting(true);
    try {
      const fileName =
        format === 'xlsx'
          ? await exportPermisosSalidaXlsx({ permisos: filteredPermisos, fecha: filterDate })
          : exportPermisosSalidaCsv({ permisos: filteredPermisos, fecha: filterDate });
      notify({ type: 'success', title: 'Reporte descargado', message: fileName });
    } catch (err) {
      notify({ type: 'error', title: 'No se pudo exportar', message: err.message });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700">
              <LogOut className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-950 sm:text-lg">Permisos de Salida</h2>
              <p className="text-xs text-slate-500">
                Sube permisos de salida autorizados o aprueba solicitudes de aprendices. En Portería
                podrán verificarlos en tiempo real por documento.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
            >
              {showCreateForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {showCreateForm ? 'Cerrar formulario' : 'Subir Permiso de Salida'}
            </button>

            <button
              type="button"
              onClick={loadPermisos}
              disabled={loading}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-emerald-700' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        {/* Formulario para subir permiso de salida */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="mb-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4"
          >
            <h3 className="text-sm font-bold text-slate-950">Nuevo Permiso de Salida</h3>

            {/* Buscar aprendiz */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                1. Buscar aprendiz (documento, nombre o ficha)
              </label>
              {selectedStudent ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {selectedStudent.nombre}
                    </p>
                    <p className="text-xs text-slate-500">
                      Doc. <span className="font-mono">{selectedStudent.documento}</span> · Ficha{' '}
                      <span className="font-mono">{selectedStudent.numero_ficha}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudent(null);
                      setStudentSearch('');
                    }}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Cambiar
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Escribe el documento o nombre del aprendiz..."
                    className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white pr-9 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-700"
                  />
                  {searchingStudents && (
                    <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-emerald-700" />
                  )}
                  {studentResults.length > 0 && (
                    <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                      {studentResults.map((st) => (
                        <li key={st.id} className="border-b border-slate-100 last:border-b-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudent(st);
                              setStudentResults([]);
                            }}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-emerald-50"
                          >
                            <span className="font-semibold text-slate-900">{st.nombre}</span>
                            <span className="font-mono text-slate-500">
                              {st.documento} · Ficha {st.numero_ficha}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="ps-fecha" className="mb-1 block text-xs font-semibold text-slate-700">
                  2. Fecha
                </label>
                <input
                  id="ps-fecha"
                  type="date"
                  value={newFecha}
                  onChange={(e) => setNewFecha(e.target.value)}
                  required
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label htmlFor="ps-hora" className="mb-1 block text-xs font-semibold text-slate-700">
                  3. Hora de salida (opcional)
                </label>
                <input
                  id="ps-hora"
                  type="time"
                  value={newHora}
                  onChange={(e) => setNewHora(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label htmlFor="ps-estado" className="mb-1 block text-xs font-semibold text-slate-700">
                  4. Estado
                </label>
                <select
                  id="ps-estado"
                  value={newEstado}
                  onChange={(e) => setNewEstado(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-700"
                >
                  <option value="Aprobado">Aprobado (habilita salida en Portería)</option>
                  <option value="Pendiente">Pendiente</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="ps-motivo" className="mb-1 block text-xs font-semibold text-slate-700">
                5. Motivo del permiso de salida
              </label>
              <textarea
                id="ps-motivo"
                rows={2}
                required
                value={newMotivo}
                onChange={(e) => setNewMotivo(e.target.value)}
                placeholder="Ej. Cita médica, diligencia personal autorizada por coordinación..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                6. Adjuntar permiso firmado o soporte (PDF o imagen, máx. 5 MB - opcional)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800"
                />
                {newFile && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-xs font-medium text-emerald-800">
                    <Paperclip className="h-3.5 w-3.5" />
                    {newFile.name}
                  </span>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating || !selectedStudent || newMotivo.trim().length < 5}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
                Guardar Permiso de Salida
              </button>
            </div>
          </form>
        )}

        {/* Filtros */}
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="md:col-span-4">
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="filter-ps-fecha"
                className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
              >
                Fecha {filterDate ? `(${formatDateDisplay(filterDate)})` : '(Todas)'}
              </label>
              {filterDate ? (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Ver todas
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setFilterDate(todayISO)}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Solo hoy
                </button>
              )}
            </div>
            <input
              id="filter-ps-fecha"
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-700"
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="filter-ps-estado"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Estado
            </label>
            <select
              id="filter-ps-estado"
              value={filterEstado}
              onChange={(e) => setFilterEstado(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-700"
            >
              <option value="Todos">Todos</option>
              <option value="Pendiente">Pendientes</option>
              <option value="Aprobado">Aprobados</option>
              <option value="Denegado">Denegados</option>
            </select>
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="filter-ps-search"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Buscar
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="filter-ps-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Documento, nombre, ficha o motivo..."
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 pr-9 pl-9 text-sm text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Estadísticas y exportación */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 tabular-nums">
            Total: {stats.total}
          </span>
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 tabular-nums">
            Pendientes: {stats.pendientes}
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 tabular-nums">
            Aprobados: {stats.aprobados}
          </span>
          <span className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 tabular-nums">
            Salieron en Portería: {stats.salieron}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filteredPermisos.length === 0 || exporting}
            onClick={() => handleExport('xlsx')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel
          </button>
          <button
            type="button"
            disabled={filteredPermisos.length === 0 || exporting}
            onClick={() => handleExport('csv')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            CSV
          </button>
        </div>
      </section>

      {/* Listado */}
      {loading ? (
        <div className="flex min-h-[180px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
          Cargando permisos de salida...
        </div>
      ) : filteredPermisos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No hay permisos de salida para los filtros seleccionados
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Puedes subir un permiso directamente con el botón &ldquo;Subir Permiso de Salida&rdquo; o
            esperar solicitudes de los aprendices.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPermisos.map((p) => {
            const meta = ESTADO_META[p.estado] || ESTADO_META.Pendiente;
            const StatusIcon = meta.icon;
            const isBusy = busyId === p.id;
            const isConfirming = confirmDeleteId === p.id;

            return (
              <article
                key={p.id}
                className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-950 sm:text-base">{p.nombre}</h3>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${meta.badge}`}
                      >
                        <StatusIcon className="h-3.5 w-3.5" />
                        {p.estado}
                      </span>
                      {p.hora_salida_real && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-900 tabular-nums">
                          <DoorOpen className="h-3.5 w-3.5" />
                          Salió · {formatTimeDisplay(p.hora_salida_real)}
                          {p.punto_salida ? ` (${p.punto_salida})` : ''}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Doc. <span className="font-mono font-semibold">{p.documento}</span> · Ficha{' '}
                      <span className="font-mono font-semibold">{p.numero_ficha}</span> · Fecha{' '}
                      <span className="font-semibold">{p.fecha}</span>
                      {p.hora_salida_autorizada
                        ? ` · Hora autorizada: ${formatTimeDisplay(p.hora_salida_autorizada)}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.archivo_path && (
                      <button
                        type="button"
                        disabled={openingFileId === p.id}
                        onClick={() => handleOpenSupport(p)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        {openingFileId === p.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ExternalLink className="h-3.5 w-3.5" />
                        )}
                        Ver soporte
                      </button>
                    )}

                    {p.estado !== 'Aprobado' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(p, 'Aprobado')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Aprobar
                      </button>
                    )}

                    {p.estado !== 'Denegado' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(p, 'Denegado')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Denegar
                      </button>
                    )}

                    {isConfirming ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(p)}
                          className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white"
                        >
                          Sí
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-lg border border-slate-300 px-2 text-xs text-slate-600"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(p.id)}
                        aria-label="Eliminar permiso de salida"
                        className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-2.5 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700">
                  <span className="font-semibold text-slate-900">Motivo:</span> {p.motivo}
                </p>

                {p.autorizado_por && (
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Revisado por <span className="font-semibold">{p.autorizado_por}</span>
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
