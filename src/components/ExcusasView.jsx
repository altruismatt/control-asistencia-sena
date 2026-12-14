import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  FileUp,
  Loader2,
  Paperclip,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  createExcusaAdmin,
  deleteExcusa,
  fetchExcusasAdmin,
  fetchFichasByCentro,
  getExcusaSignedUrl,
  revisarExcusa,
  validateExcusaFile,
} from '../services/attendanceService.js';
import {
  formatDateDisplay,
  getTodayLocalISO,
  normalizeSearchText,
} from '../utils/dateUtils.js';

const STATUS_STYLE = {
  Pendiente: {
    pill: 'border-amber-200 bg-amber-50 text-amber-900',
    border: 'border-amber-300/80',
    icon: Clock,
    label: 'Pendiente',
  },
  Aprobada: {
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    border: 'border-emerald-300/80',
    icon: CheckCircle2,
    label: 'Aprobada',
  },
  Denegada: {
    pill: 'border-rose-200 bg-rose-50 text-rose-900',
    border: 'border-rose-300/80',
    icon: XCircle,
    label: 'Denegada',
  },
};

function SoportePreviewModal({ preview, onClose }) {
  if (!preview) return null;
  const isImage = String(preview.mime || '').startsWith('image/');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Vista previa del soporte médico"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-slate-950 sm:text-base">
              {preview.nombre || 'Soporte médico adjunto'}
            </h3>
            <p className="text-[11px] text-slate-500">
              Enlace privado temporal (válido por 5 minutos)
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={preview.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
              Abrir / Descargar
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-3 sm:p-4">
          {isImage ? (
            <div className="flex justify-center">
              <img
                src={preview.url}
                alt={preview.nombre || 'Soporte médico'}
                className="max-h-[72vh] w-auto rounded-lg border border-slate-200 bg-white object-contain"
              />
            </div>
          ) : (
            <iframe
              src={preview.url}
              title={preview.nombre || 'Soporte médico PDF'}
              className="h-[68vh] w-full rounded-lg border border-slate-200 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ExcusaReviewCard({
  excusa,
  reviewerEmail,
  onReview,
  onOpenAttachment,
  onDelete,
  busyId,
  openingFileId,
}) {
  const [observacion, setObservacion] = useState(() => excusa.observacion_admin || '');
  const [marcarAsistio, setMarcarAsistio] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const meta = STATUS_STYLE[excusa.estado] || STATUS_STYLE.Pendiente;
  const StatusIcon = meta.icon;
  const isBusy = busyId === excusa.id;
  const isOpening = openingFileId === excusa.id;

  return (
    <article className={`rounded-xl border bg-white p-4 transition ${meta.border}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold text-slate-950">
            {excusa.aprendiz?.nombre || 'Aprendiz'}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              Doc. {excusa.aprendiz?.documento || '—'}
            </span>
            <span>·</span>
            <span className="font-mono font-medium text-slate-700 tabular-nums">
              Ficha {excusa.aprendiz?.numero_ficha || '—'}
            </span>
            <span>·</span>
            <span>{excusa.aprendiz?.centro_nombre || 'Sin centro'}</span>
          </div>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${meta.pill}`}
        >
          <StatusIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
          {meta.label}
        </span>
      </div>

      {/* Fecha y motivo */}
      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Calendar className="h-3.5 w-3.5 text-emerald-700" strokeWidth={1.75} />
            Fecha de la falta / novedad: {formatDateDisplay(excusa.fecha)}
          </span>
          {excusa.revisado_en && excusa.revisado_por && (
            <span className="text-[11px] text-slate-500">
              Revisó: {excusa.revisado_por}
            </span>
          )}
        </div>
        <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
          {excusa.motivo}
        </p>

        {excusa.archivo_path && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5">
            <button
              type="button"
              onClick={() => onOpenAttachment(excusa)}
              disabled={isOpening}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {isOpening ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-emerald-700" strokeWidth={1.75} />
              )}
              <span>Ver soporte médico</span>
            </button>
            <span className="inline-flex min-w-0 items-center gap-1 text-xs text-slate-600">
              <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.75} />
              <span className="truncate max-w-[240px]">
                {excusa.archivo_nombre || 'Archivo soporte'}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Área de decisión del instructor / administrador */}
      <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
        <div>
          <label
            htmlFor={`obs-${excusa.id}`}
            className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
          >
            Observación del instructor (visible para el aprendiz)
          </label>
          <input
            id={`obs-${excusa.id}`}
            type="text"
            value={observacion}
            onChange={(e) => setObservacion(e.target.value)}
            placeholder="Ej. Incapacidad EPS verificada / Falta sello o fecha ilegible..."
            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 select-none">
          <input
            type="checkbox"
            checked={marcarAsistio}
            onChange={(e) => setMarcarAsistio(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
          />
          <span>
            Al aprobar, marcar asistencia del {formatDateDisplay(excusa.fecha)} como{' '}
            <strong className="text-emerald-800">Asistió</strong>
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onReview({
                  excusa,
                  estado: 'Aprobada',
                  observacion,
                  revisadoPor: reviewerEmail,
                  marcarAsistio,
                })
              }
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition sm:text-sm ${
                excusa.estado === 'Aprobada'
                  ? 'border border-emerald-700 bg-emerald-700 text-white'
                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
              } disabled:opacity-60`}
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
              )}
              Aprobar excusa
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onReview({
                  excusa,
                  estado: 'Denegada',
                  observacion,
                  revisadoPor: reviewerEmail,
                  marcarAsistio: false,
                })
              }
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-4 text-xs font-semibold transition sm:text-sm ${
                excusa.estado === 'Denegada'
                  ? 'border-rose-700 bg-rose-700 text-white'
                  : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
              } disabled:opacity-60`}
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" strokeWidth={1.75} />
              )}
              Denegar excusa
            </button>
          </div>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={isBusy}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              Eliminar
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDelete(excusa)}
                disabled={isBusy}
                className="min-h-[36px] rounded-lg bg-rose-700 px-3 text-xs font-semibold text-white hover:bg-rose-800"
              >
                Confirmar borrado
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={isBusy}
                className="min-h-[36px] rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default function ExcusasView({
  centros,
  selectedCentroId,
  selectedFicha,
  aprendices = [],
  reviewerEmail = '',
  onExcusasChanged,
  notify,
}) {
  const [filterCentroId, setFilterCentroId] = useState('');
  const [filterFicha, setFilterFicha] = useState('');
  const [filterFichasList, setFilterFichasList] = useState([]);
  const [filterEstado, setFilterEstado] = useState('Todas');
  const [filterFecha, setFilterFecha] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const [excusas, setExcusas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [openingFileId, setOpeningFileId] = useState(null);
  const [previewModal, setPreviewModal] = useState(null);

  // Registro manual de excusa por parte del instructor
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualAprendizId, setManualAprendizId] = useState('');
  const [manualFecha, setManualFecha] = useState(() => getTodayLocalISO());
  const [manualMotivo, setManualMotivo] = useState('');
  const [manualEstado, setManualEstado] = useState('Aprobada');
  const [manualObs, setManualObs] = useState('');
  const [manualFile, setManualFile] = useState(null);
  const [savingManual, setSavingManual] = useState(false);
  const manualFileRef = useRef(null);

  const todayISO = getTodayLocalISO();

  const loadExcusas = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchExcusasAdmin({
        centroId: filterCentroId || undefined,
        numeroFicha: filterFicha || undefined,
        fecha: filterFecha || undefined,
      });
      setExcusas(rows);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al cargar excusas',
        message: err.message,
      });
    } finally {
      setLoading(false);
    }
  }, [filterCentroId, filterFicha, filterFecha, notify]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) loadExcusas();
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loadExcusas]);

  const handleFilterCentroChange = async (nextCentro) => {
    setFilterCentroId(nextCentro);
    setFilterFicha('');
    if (!nextCentro) {
      setFilterFichasList([]);
      return;
    }
    try {
      const data = await fetchFichasByCentro(nextCentro);
      setFilterFichasList(data);
    } catch {
      setFilterFichasList([]);
    }
  };

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let denied = 0;
    for (const item of excusas) {
      if (item.estado === 'Pendiente') pending += 1;
      else if (item.estado === 'Aprobada') approved += 1;
      else if (item.estado === 'Denegada') denied += 1;
    }
    return {
      total: excusas.length,
      Pendiente: pending,
      Aprobada: approved,
      Denegada: denied,
    };
  }, [excusas]);

  const filteredExcusas = useMemo(() => {
    const cleanQuery = normalizeSearchText(searchTerm);
    return excusas.filter((item) => {
      if (filterEstado !== 'Todas' && item.estado !== filterEstado) return false;
      if (!cleanQuery) return true;
      const haystack = normalizeSearchText(
        `${item.aprendiz?.nombre || ''} ${item.aprendiz?.documento || ''} ${item.aprendiz?.numero_ficha || ''} ${item.motivo || ''}`
      );
      return haystack.includes(cleanQuery);
    });
  }, [excusas, filterEstado, searchTerm]);

  const handleReview = async ({ excusa, estado, observacion, revisadoPor, marcarAsistio }) => {
    setBusyId(excusa.id);
    try {
      await revisarExcusa({
        excusaId: excusa.id,
        estado,
        observacion,
        revisadoPor,
        marcarAsistio,
        aprendizId: excusa.aprendiz_id,
        fecha: excusa.fecha,
      });

      notify({
        type: estado === 'Aprobada' ? 'success' : 'info',
        title: `Excusa ${estado.toLowerCase()}`,
        message:
          estado === 'Aprobada' && marcarAsistio
            ? `${excusa.aprendiz?.nombre || 'El aprendiz'} quedó con asistencia Asistió.`
            : `Decisión guardada para ${excusa.aprendiz?.nombre || 'el aprendiz'}.`,
      });

      await loadExcusas();
      if (onExcusasChanged) await onExcusasChanged();
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo guardar la revisión',
        message: err.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenAttachment = async (excusa) => {
    if (!excusa.archivo_path) return;
    setOpeningFileId(excusa.id);
    try {
      const signedUrl = await getExcusaSignedUrl(excusa.archivo_path, 300);
      setPreviewModal({
        url: signedUrl,
        nombre: excusa.archivo_nombre,
        mime: excusa.archivo_mime,
      });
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

  const handleDelete = async (excusa) => {
    setBusyId(excusa.id);
    try {
      await deleteExcusa({ excusaId: excusa.id, archivoPath: excusa.archivo_path });
      notify({
        type: 'info',
        title: 'Excusa eliminada',
        message: `Se eliminó la solicitud de ${excusa.aprendiz?.nombre || 'aprendiz'}.`,
      });
      await loadExcusas();
      if (onExcusasChanged) await onExcusasChanged();
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo eliminar',
        message: err.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSelectManualFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      validateExcusaFile(file);
      setManualFile(file);
    } catch (err) {
      setManualFile(null);
      if (manualFileRef.current) manualFileRef.current.value = '';
      notify({
        type: 'warning',
        title: 'Archivo no válido',
        message: err.message,
      });
    }
  };

  const handleSubmitManual = async (e) => {
    e.preventDefault();
    const targetAprendiz = aprendices.find((a) => String(a.id) === String(manualAprendizId));
    if (!targetAprendiz) {
      notify({
        type: 'warning',
        title: 'Selecciona un aprendiz',
        message: 'Elige primero el aprendiz de la ficha activa.',
      });
      return;
    }

    setSavingManual(true);
    try {
      await createExcusaAdmin({
        aprendizId: targetAprendiz.id,
        documento: targetAprendiz.documento,
        fecha: manualFecha,
        motivo: manualMotivo,
        file: manualFile,
        estado: manualEstado,
        observacion: manualObs,
        revisadoPor: reviewerEmail,
      });

      notify({
        type: 'success',
        title: 'Excusa registrada',
        message: `Registrada para ${targetAprendiz.nombre} (${manualEstado}).`,
      });
      setManualMotivo('');
      setManualObs('');
      setManualFile(null);
      if (manualFileRef.current) manualFileRef.current.value = '';
      setShowManualForm(false);
      await loadExcusas();
      if (onExcusasChanged) await onExcusasChanged();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al registrar excusa',
        message: err.message,
      });
    } finally {
      setSavingManual(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabecera y estadísticas rápidas */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-950 sm:text-xl">
              <FileText className="h-5 w-5 text-emerald-700" strokeWidth={1.75} />
              Excusas Médicas y Justificaciones
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Revisa las excusas radicadas por los aprendices, abre el soporte médico privado y aprueba o deniega cada solicitud.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowManualForm((prev) => !prev)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <FilePlus2 className="h-4 w-4" strokeWidth={1.75} />
              <span>{showManualForm ? 'Cerrar formulario' : 'Registrar excusa'}</span>
            </button>
            <button
              type="button"
              onClick={loadExcusas}
              disabled={loading}
              aria-label="Actualizar excusas"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
          </div>
        </div>

        {/* Pestañas de filtro rápido por estado */}
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            { id: 'Todas', label: 'Todas', count: counts.total, tone: 'border-slate-300 bg-slate-50 text-slate-800' },
            { id: 'Pendiente', label: 'Pendientes', count: counts.Pendiente, tone: 'border-amber-200 bg-amber-50 text-amber-900' },
            { id: 'Aprobada', label: 'Aprobadas', count: counts.Aprobada, tone: 'border-emerald-200 bg-emerald-50 text-emerald-900' },
            { id: 'Denegada', label: 'Denegadas', count: counts.Denegada, tone: 'border-rose-200 bg-rose-50 text-rose-900' },
          ].map((tab) => {
            const active = filterEstado === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterEstado(tab.id)}
                className={`inline-flex min-h-[36px] items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : `${tab.tone} hover:opacity-90`
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-800'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Formulario opcional de registro manual por parte del instructor */}
      {showManualForm && (
        <section className="rounded-xl border border-emerald-200 bg-white p-4 sm:p-5">
          <h3 className="text-sm font-bold text-slate-950 sm:text-base">
            Registrar excusa manualmente
          </h3>
          {!selectedCentroId || !selectedFicha || aprendices.length === 0 ? (
            <p className="mt-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-600">
              Para registrar una excusa desde aquí, selecciona primero un Centro de Formación y una Ficha con aprendices en la pestaña Asistencia. Los aprendices también pueden radicar sus propias excusas directamente desde el Portal Aprendiz.
            </p>
          ) : (
            <form onSubmit={handleSubmitManual} className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label className="mb-1 block text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Aprendiz (Ficha {selectedFicha}) *
                  </label>
                  <select
                    value={manualAprendizId}
                    onChange={(e) => setManualAprendizId(e.target.value)}
                    required
                    className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-700"
                  >
                    <option value="">Selecciona un aprendiz...</option>
                    {aprendices.map((ap) => (
                      <option key={ap.id} value={ap.id}>
                        {ap.nombre} · Doc. {ap.documento}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Fecha novedad *
                  </label>
                  <input
                    type="date"
                    value={manualFecha}
                    onChange={(e) => setManualFecha(e.target.value || todayISO)}
                    required
                    className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-700"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="mb-1 block text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Estado inicial
                  </label>
                  <select
                    value={manualEstado}
                    onChange={(e) => setManualEstado(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-700"
                  >
                    <option value="Pendiente">Pendiente de revisión</option>
                    <option value="Aprobada">Aprobada inmediatamente</option>
                    <option value="Denegada">Denegada</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Causa o descripción de la excusa *
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1500}
                    value={manualMotivo}
                    onChange={(e) => setManualMotivo(e.target.value)}
                    placeholder="Motivo de la incapacidad o ausencia..."
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Observación administrativa (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={manualObs}
                    onChange={(e) => setManualObs(e.target.value)}
                    placeholder="Nota del instructor..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-700"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                    <FileUp className="h-4 w-4 text-emerald-700" strokeWidth={1.75} />
                    <span>{manualFile ? 'Cambiar soporte PDF/Imagen' : 'Adjuntar soporte (opcional)'}</span>
                    <input
                      ref={manualFileRef}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                      onChange={handleSelectManualFile}
                      className="sr-only"
                    />
                  </label>
                  {manualFile && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-900">
                      <Paperclip className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span className="truncate max-w-[160px]">{manualFile.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setManualFile(null);
                          if (manualFileRef.current) manualFileRef.current.value = '';
                        }}
                        className="rounded p-0.5 hover:bg-emerald-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingManual}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 sm:text-sm"
                >
                  {savingManual ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  Guardar excusa
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Filtros de búsqueda */}
      <section className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-12 sm:p-4">
        <div className="relative sm:col-span-5">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar aprendiz, documento, ficha o motivo..."
            className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-8 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-700"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Limpiar búsqueda"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="sm:col-span-3">
          <select
            value={filterCentroId}
            onChange={(e) => handleFilterCentroChange(e.target.value)}
            aria-label="Filtrar por centro"
            className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-emerald-700"
          >
            <option value="">Todos los centros</option>
            {centros.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <select
            value={filterFicha}
            onChange={(e) => setFilterFicha(e.target.value)}
            disabled={!filterCentroId}
            aria-label="Filtrar por ficha"
            className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-emerald-700 disabled:bg-slate-50 disabled:text-slate-400"
          >
            <option value="">Todas las fichas</option>
            {filterFichasList.map((f) => (
              <option key={f.numero_ficha} value={f.numero_ficha}>
                {f.numero_ficha}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 sm:col-span-2">
          <input
            type="date"
            value={filterFecha}
            onChange={(e) => setFilterFecha(e.target.value)}
            aria-label="Filtrar por fecha"
            className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-700"
          />
          {filterFecha && (
            <button
              type="button"
              onClick={() => setFilterFecha('')}
              aria-label="Quitar filtro de fecha"
              className="min-h-[42px] shrink-0 rounded-lg border border-slate-300 px-2 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </section>

      {/* Listado de excusas */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-14 text-slate-500">
          <Loader2 className="mb-2 h-6 w-6 animate-spin text-emerald-700" />
          <p className="text-sm font-medium">Cargando excusas médicas...</p>
        </div>
      ) : filteredExcusas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">
            No hay excusas registradas con los filtros seleccionados
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Cuando un aprendiz radique una excusa desde el Portal Aprendiz aparecerá aquí para su aprobación o rechazo.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredExcusas.map((excusa) => (
            <ExcusaReviewCard
              key={excusa.id}
              excusa={excusa}
              reviewerEmail={reviewerEmail}
              onReview={handleReview}
              onOpenAttachment={handleOpenAttachment}
              onDelete={handleDelete}
              busyId={busyId}
              openingFileId={openingFileId}
            />
          ))}
        </div>
      )}

      <SoportePreviewModal
        preview={previewModal}
        onClose={() => setPreviewModal(null)}
      />
    </div>
  );
}
