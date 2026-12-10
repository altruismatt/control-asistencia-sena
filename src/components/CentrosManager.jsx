import { useState } from 'react';
import {
  Check,
  FileUp,
  Landmark,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  createCentro,
  deleteCentro,
  updateCentro,
} from '../services/attendanceService.js';

export default function CentrosManager({
  centros,
  selectedCentroId,
  onSelectCentro,
  onCentrosChanged,
  onGoToAttendance,
  onGoToImport,
  loading,
  notify,
  isSupabaseReady,
  onOpenConfig,
}) {
  const [newNombre, setNewNombre] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editingNombre, setEditingNombre] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!isSupabaseReady) {
      onOpenConfig();
      return;
    }
    const clean = newNombre.trim();
    if (!clean) {
      notify({
        type: 'warning',
        title: 'Nombre requerido',
        message: 'Escribe el nombre del Centro de Formación.',
      });
      return;
    }

    setCreating(true);
    try {
      const created = await createCentro(clean);
      setNewNombre('');
      await onCentrosChanged(String(created.id));
      notify({
        type: 'success',
        title: 'Centro creado',
        message: `"${created.nombre}" quedó seleccionado para filtrar fichas.`,
      });
    } catch (err) {
      notify({ type: 'error', title: 'Error al crear centro', message: err.message });
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (centro) => {
    setEditingId(centro.id);
    setEditingNombre(centro.nombre);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (id) => {
    const clean = editingNombre.trim();
    if (!clean) {
      notify({ type: 'warning', title: 'Nombre vacío', message: 'Escribe un nombre válido.' });
      return;
    }

    setSavingEdit(true);
    try {
      await updateCentro(id, clean);
      setEditingId(null);
      await onCentrosChanged();
      notify({ type: 'success', title: 'Centro actualizado', message: `Nombre actualizado a "${clean}".` });
    } catch (err) {
      notify({ type: 'error', title: 'Error al actualizar', message: err.message });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    try {
      await deleteCentro(id);
      setConfirmDeleteId(null);
      const fallbackSelected = String(id) === selectedCentroId ? '' : selectedCentroId;
      await onCentrosChanged(fallbackSelected);
      notify({ type: 'info', title: 'Centro eliminado', message: 'El centro fue eliminado correctamente.' });
    } catch (err) {
      notify({ type: 'error', title: 'No se pudo eliminar', message: err.message });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Crear centro */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-950">Centros de Formación</h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Crea y selecciona un centro. Todas las fichas y asistencias se filtran por el centro activo.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={newNombre}
            onChange={(e) => setNewNombre(e.target.value)}
            placeholder="Ej. Centro de Electricidad, Electrónica y Telecomunicaciones"
            aria-label="Nombre del nuevo Centro de Formación"
            className="min-h-[46px] flex-1 rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" strokeWidth={2} />
            )}
            Agregar Centro
          </button>
        </form>
      </section>

      {/* Lista de centros */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Centros registrados ({centros.length})
          </h3>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : centros.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600">
              <Landmark className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <p className="mt-2.5 text-sm font-semibold text-slate-800">Aún no hay Centros de Formación</p>
            <p className="mt-1 text-xs text-slate-500">
              Crea tu primer centro arriba para empezar a cargar fichas y tomar asistencia.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {centros.map((centro) => {
              const isSelected = String(centro.id) === selectedCentroId;
              const isEditing = editingId === centro.id;
              const isConfirmingDelete = confirmDeleteId === centro.id;

              return (
                <div
                  key={centro.id}
                  className={`rounded-xl border p-4 transition ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={editingNombre}
                        onChange={(e) => setEditingNombre(e.target.value)}
                        className="min-h-[42px] flex-1 rounded-lg border border-emerald-500 bg-white px-3 text-sm font-medium text-slate-900 outline-none"
                        autoFocus
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => handleSaveEdit(centro.id)}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 sm:flex-none"
                        >
                          {savingEdit ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" strokeWidth={2} />}
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          <X className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Landmark
                            className={`h-4 w-4 shrink-0 ${
                              isSelected ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                            strokeWidth={1.75}
                          />
                          <p className="truncate text-sm font-semibold text-slate-950 sm:text-base">
                            {centro.nombre}
                          </p>
                        </div>
                        {isSelected && (
                          <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                            Centro activo
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isSelected && (
                          <button
                            type="button"
                            onClick={() => onSelectCentro(String(centro.id))}
                            className="min-h-[40px] rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                          >
                            Seleccionar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCentro(String(centro.id));
                            onGoToAttendance();
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <ListChecks className="h-3.5 w-3.5 text-slate-600" strokeWidth={1.75} />
                          Asistencia
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCentro(String(centro.id));
                            onGoToImport();
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <FileUp className="h-3.5 w-3.5 text-slate-600" strokeWidth={1.75} />
                          Cargar ficha
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(centro)}
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                          aria-label={`Editar ${centro.nombre}`}
                        >
                          <Pencil className="h-4 w-4" strokeWidth={1.75} />
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === centro.id}
                              onClick={() => handleDelete(centro.id)}
                              className="min-h-[40px] rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              {deletingId === centro.id ? 'Eliminando...' : 'Confirmar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[40px] rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-600"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(centro.id)}
                            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 transition hover:bg-rose-50"
                            aria-label={`Eliminar ${centro.nombre}`}
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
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
