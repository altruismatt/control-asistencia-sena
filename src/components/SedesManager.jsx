import { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { createSede, deleteSede, updateSede } from '../services/attendanceService.js';

const DEFAULT_SEDES = ['Occidente', 'Salesianos', 'Sagrado', 'CLEM'];

export default function SedesManager({
  sedes,
  selectedSedeId,
  onSelectSede,
  onSedesChanged,
  onUseSede,
  loading,
  onRefresh,
  notify,
}) {
  const [newNombre, setNewNombre] = useState('');
  const [creating, setCreating] = useState(false);
  const [seedingDefaults, setSeedingDefaults] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editingNombre, setEditingNombre] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const missingDefaultSedes = useMemo(() => {
    const existing = new Set(sedes.map((s) => String(s.nombre ?? '').trim().toLowerCase()));
    return DEFAULT_SEDES.filter((name) => !existing.has(name.toLowerCase()));
  }, [sedes]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const clean = newNombre.trim();
    if (clean.length < 2) return;

    setCreating(true);
    try {
      const created = await createSede(clean);
      setNewNombre('');
      await onSedesChanged();
      onSelectSede(String(created.id));
      notify({
        type: 'success',
        title: 'Sede creada',
        message: `La sede "${created.nombre}" quedó lista para usar.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo crear la sede',
        message: err.message,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleSeedDefaults = async () => {
    if (missingDefaultSedes.length === 0) return;
    setSeedingDefaults(true);
    try {
      for (const name of missingDefaultSedes) {
        await createSede(name);
      }
      await onSedesChanged();
      notify({
        type: 'success',
        title: 'Sedes agregadas',
        message: `Se crearon: ${missingDefaultSedes.join(', ')}.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudieron crear todas las sedes',
        message: err.message,
      });
    } finally {
      setSeedingDefaults(false);
    }
  };

  const startEdit = (sede) => {
    setEditingId(sede.id);
    setEditingNombre(sede.nombre);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingId) return;
    setSavingEdit(true);
    try {
      await updateSede(editingId, editingNombre);
      setEditingId(null);
      setEditingNombre('');
      await onSedesChanged();
      notify({
        type: 'success',
        title: 'Sede actualizada',
        message: 'El nombre de la sede se guardó correctamente.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo renombrar la sede',
        message: err.message,
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    try {
      await deleteSede(id);
      if (String(selectedSedeId) === String(id)) {
        onSelectSede('ALL');
      }
      setConfirmDeleteId(null);
      await onSedesChanged();
      notify({
        type: 'info',
        title: 'Sede eliminada',
        message: 'La sede fue eliminada correctamente.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo eliminar',
        message: err.message,
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
              <Building2 className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-950 sm:text-lg">Gestión de Sedes</h2>
              <p className="text-xs text-slate-500">
                Administra las sedes (Occidente, Salesianos, Sagrado, CLEM y nuevas) para filtrar
                fichas, asistencia, portería y reportes.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {/* Botón rápido para cargar las 4 sedes si falta alguna */}
        {missingDefaultSedes.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
            <p className="text-xs font-medium text-emerald-950">
              Faltan sedes iniciales por crear:{' '}
              <span className="font-bold">{missingDefaultSedes.join(', ')}</span>
            </p>
            <button
              type="button"
              disabled={seedingDefaults}
              onClick={handleSeedDefaults}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {seedingDefaults ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Crear sedes faltantes
            </button>
          </div>
        )}

        {/* Formulario nueva sede */}
        <form onSubmit={handleCreate} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newNombre}
            onChange={(e) => setNewNombre(e.target.value)}
            placeholder="Nombre de nueva sede (ej. Sede Norte)..."
            aria-label="Nombre de nueva sede"
            className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
          />
          <button
            type="submit"
            disabled={creating || newNombre.trim().length < 2}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" strokeWidth={2} />
            )}
            Agregar Sede
          </button>
        </form>
      </section>

      {/* Listado de Sedes */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Sedes registradas ({sedes.length})
          </h3>
          {selectedSedeId !== 'ALL' && (
            <button
              type="button"
              onClick={() => onSelectSede('ALL')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Ver todas las sedes
            </button>
          )}
        </div>

        {loading && sedes.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
            Cargando sedes...
          </div>
        ) : sedes.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
            No hay sedes registradas todavía.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {sedes.map((sede) => {
              const isActive = String(selectedSedeId) === String(sede.id);
              const isEditing = editingId === sede.id;
              const isConfirmingDelete = confirmDeleteId === sede.id;

              return (
                <div
                  key={sede.id}
                  className={`rounded-xl border p-3.5 transition ${
                    isActive
                      ? 'border-emerald-400 bg-emerald-50/40'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  {isEditing ? (
                    <form onSubmit={handleSaveEdit} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editingNombre}
                        onChange={(e) => setEditingNombre(e.target.value)}
                        autoFocus
                        className="min-h-[36px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={savingEdit || editingNombre.trim().length < 2}
                        aria-label="Guardar nombre"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        {savingEdit ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancelar"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="truncate text-sm font-bold text-slate-950">
                            {sede.nombre}
                          </h4>
                          {isActive && (
                            <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">
                              Activa
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUseSede(String(sede.id))}
                          className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold transition ${
                            isActive
                              ? 'bg-emerald-700 text-white'
                              : 'border border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50'
                          }`}
                        >
                          {isActive ? 'Ver fichas' : 'Usar sede'}
                        </button>

                        <button
                          type="button"
                          onClick={() => startEdit(sede)}
                          aria-label={`Renombrar ${sede.nombre}`}
                          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === sede.id}
                              onClick={() => handleDelete(sede.id)}
                              className="min-h-[34px] rounded-lg bg-rose-600 px-2 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              {deletingId === sede.id ? '...' : 'Sí'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-600"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(sede.id)}
                            aria-label={`Eliminar ${sede.nombre}`}
                            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
