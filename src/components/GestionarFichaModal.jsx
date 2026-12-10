import { useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteAprendiz,
  deleteFicha,
  updateAprendiz,
  updateFichaInfo,
  upsertAprendices,
} from '../services/attendanceService.js';
import {
  cleanDocumento,
  formatNombre,
  isValidDocumento,
  isValidNombre,
} from '../utils/apprenticeParser.js';
import { normalizeSearchText } from '../utils/dateUtils.js';

export default function GestionarFichaModal({
  centroId,
  numeroFicha,
  programaFormativo,
  aprendices,
  onClose,
  onFichaUpdated,
  onFichaDeleted,
  notify,
}) {
  const [fichaDraft, setFichaDraft] = useState(numeroFicha);
  const [programaDraft, setProgramaDraft] = useState(programaFormativo);
  const [savingMeta, setSavingMeta] = useState(false);

  const [filterText, setFilterText] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editDoc, setEditDoc] = useState('');
  const [editNombre, setEditNombre] = useState('');
  const [savingRowId, setSavingRowId] = useState(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newDoc, setNewDoc] = useState('');
  const [newNombre, setNewNombre] = useState('');
  const [addingAprendiz, setAddingAprendiz] = useState(false);

  const [confirmDeleteFicha, setConfirmDeleteFicha] = useState(false);
  const [deletingFicha, setDeletingFicha] = useState(false);

  const filteredAprendices = useMemo(() => {
    const q = normalizeSearchText(filterText);
    if (!q) return aprendices;
    return aprendices.filter(
      (a) =>
        String(a.documento ?? '').includes(q) ||
        normalizeSearchText(a.nombre).includes(q)
    );
  }, [aprendices, filterText]);

  const handleSaveMeta = async (e) => {
    e.preventDefault();
    const nextFicha = fichaDraft.trim();
    const nextPrograma = programaDraft.trim();

    if (!nextFicha) {
      notify({ type: 'warning', title: 'Ficha requerida', message: 'Ingresa un número de Ficha válido.' });
      return;
    }

    setSavingMeta(true);
    try {
      const updated = await updateFichaInfo(centroId, numeroFicha, {
        numeroFicha: nextFicha,
        programaFormativo: nextPrograma,
      });
      notify({
        type: 'success',
        title: 'Datos de ficha actualizados',
        message: `Ficha ${updated.numeroFicha}${updated.programaFormativo ? ` · ${updated.programaFormativo}` : ''}`,
      });
      await onFichaUpdated(updated.numeroFicha);
    } catch (err) {
      notify({ type: 'error', title: 'Error al actualizar ficha', message: err.message });
    } finally {
      setSavingMeta(false);
    }
  };

  const startEditRow = (aprendiz) => {
    setEditingId(aprendiz.id);
    setEditDoc(aprendiz.documento);
    setEditNombre(aprendiz.nombre);
    setConfirmDeleteId(null);
  };

  const handleSaveRow = async (aprendizId) => {
    const cleanDoc = cleanDocumento(editDoc);
    const cleanName = formatNombre(editNombre);

    if (!isValidDocumento(cleanDoc)) {
      notify({ type: 'warning', title: 'Documento inválido', message: 'Debe tener entre 6 y 12 dígitos.' });
      return;
    }
    if (!isValidNombre(cleanName)) {
      notify({ type: 'warning', title: 'Nombre inválido', message: 'Escribe el nombre completo.' });
      return;
    }

    setSavingRowId(aprendizId);
    try {
      await updateAprendiz(aprendizId, { documento: cleanDoc, nombre: cleanName });
      setEditingId(null);
      notify({ type: 'success', title: 'Aprendiz actualizado', message: `${cleanName} (${cleanDoc})` });
      await onFichaUpdated(fichaDraft.trim() || numeroFicha);
    } catch (err) {
      notify({ type: 'error', title: 'No se pudo actualizar', message: err.message });
    } finally {
      setSavingRowId(null);
    }
  };

  const handleDeleteRow = async (aprendiz) => {
    setDeletingId(aprendiz.id);
    try {
      await deleteAprendiz(aprendiz.id);
      setConfirmDeleteId(null);
      notify({
        type: 'info',
        title: 'Aprendiz retirado de la ficha',
        message: `${aprendiz.nombre} fue eliminado del listado.`,
      });
      await onFichaUpdated(fichaDraft.trim() || numeroFicha);
    } catch (err) {
      notify({ type: 'error', title: 'Error al retirar aprendiz', message: err.message });
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddAprendiz = async (e) => {
    e.preventDefault();
    const cleanDoc = cleanDocumento(newDoc);
    const cleanName = formatNombre(newNombre);

    if (!isValidDocumento(cleanDoc) || !isValidNombre(cleanName)) {
      notify({
        type: 'warning',
        title: 'Datos incompletos',
        message: 'Ingresa un documento (6-12 dígitos) y nombre completo.',
      });
      return;
    }

    setAddingAprendiz(true);
    try {
      await upsertAprendices(
        centroId,
        fichaDraft.trim() || numeroFicha,
        [{ documento: cleanDoc, nombre: cleanName }],
        programaDraft.trim()
      );
      setNewDoc('');
      setNewNombre('');
      setShowAddForm(false);
      notify({
        type: 'success',
        title: 'Aprendiz agregado',
        message: `${cleanName} quedó incluido en la ficha.`,
      });
      await onFichaUpdated(fichaDraft.trim() || numeroFicha);
    } catch (err) {
      notify({ type: 'error', title: 'Error al agregar', message: err.message });
    } finally {
      setAddingAprendiz(false);
    }
  };

  const handleDeleteEntireFicha = async () => {
    setDeletingFicha(true);
    try {
      const result = await deleteFicha(centroId, numeroFicha);
      notify({
        type: 'info',
        title: `Ficha ${numeroFicha} eliminada`,
        message: `Se eliminaron ${result.deletedCount} aprendices y su historial de asistencias.`,
      });
      onClose();
      await onFichaDeleted(numeroFicha);
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo borrar la ficha',
        message: err.message,
      });
    } finally {
      setDeletingFicha(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gestionar-ficha-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="gestionar-ficha-title" className="text-base font-bold text-slate-950">
              Editar Ficha {numeroFicha}
            </h2>
            <p className="text-xs text-slate-500">
              Modifica datos de la ficha o retira aprendices que salieron del programa ({aprendices.length} activos).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label="Cerrar edición de ficha"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Datos generales de la ficha */}
          <form
            onSubmit={handleSaveMeta}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label htmlFor="edit-meta-ficha" className="mb-1 block text-xs font-semibold text-slate-700">
                  Número de Ficha
                </label>
                <input
                  id="edit-meta-ficha"
                  type="text"
                  inputMode="numeric"
                  value={fichaDraft}
                  onChange={(e) => setFichaDraft(e.target.value.trim())}
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>
              <div className="sm:col-span-8">
                <label htmlFor="edit-meta-programa" className="mb-1 block text-xs font-semibold text-slate-700">
                  Programa Formativo
                </label>
                <input
                  id="edit-meta-programa"
                  type="text"
                  value={programaDraft}
                  onChange={(e) => setProgramaDraft(e.target.value)}
                  placeholder="Nombre del programa..."
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="submit"
                disabled={savingMeta}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                {savingMeta ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                )}
                Guardar cambios de ficha
              </button>
            </div>
          </form>

          {/* Barra buscar / agregar */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filtrar aprendiz por documento o nombre..."
                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-700 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              Agregar aprendiz
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddAprendiz}
              className="grid grid-cols-1 gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 sm:grid-cols-12"
            >
              <input
                type="text"
                inputMode="numeric"
                value={newDoc}
                onChange={(e) => setNewDoc(e.target.value.replace(/\D/g, ''))}
                placeholder="Documento (6-12 dígitos)"
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm outline-none sm:col-span-4"
              />
              <input
                type="text"
                value={newNombre}
                onChange={(e) => setNewNombre(e.target.value)}
                placeholder="Nombre completo"
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none sm:col-span-5"
              />
              <button
                type="submit"
                disabled={addingAprendiz}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 sm:col-span-3"
              >
                {addingAprendiz ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Guardar'}
              </button>
            </form>
          )}

          {/* Listado editable y opción de retirar */}
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {filteredAprendices.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No hay aprendices que coincidan con el filtro.
              </p>
            ) : (
              filteredAprendices.map((aprendiz) => {
                const isEditing = editingId === aprendiz.id;
                const isConfirming = confirmDeleteId === aprendiz.id;

                return (
                  <div key={aprendiz.id} className="p-3">
                    {isEditing ? (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={editDoc}
                          onChange={(e) => setEditDoc(e.target.value.replace(/\D/g, ''))}
                          className="min-h-[38px] rounded-lg border border-emerald-500 px-2.5 font-mono text-sm sm:w-36"
                        />
                        <input
                          type="text"
                          value={editNombre}
                          onChange={(e) => setEditNombre(e.target.value)}
                          className="min-h-[38px] flex-1 rounded-lg border border-emerald-500 px-2.5 text-sm"
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={savingRowId === aprendiz.id}
                            onClick={() => handleSaveRow(aprendiz.id)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white"
                          >
                            {savingRowId === aprendiz.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" strokeWidth={2} />
                            )}
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-600"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {aprendiz.nombre}
                          </p>
                          <p className="font-mono text-xs text-slate-500 tabular-nums">
                            Doc. {aprendiz.documento}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditRow(aprendiz)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Editar
                          </button>

                          {isConfirming ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === aprendiz.id}
                                onClick={() => handleDeleteRow(aprendiz)}
                                className="min-h-[36px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white hover:bg-rose-700"
                              >
                                {deletingId === aprendiz.id ? 'Retirando...' : 'Confirmar retiro'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[36px] rounded-lg border border-slate-300 px-2 text-xs text-slate-600"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(aprendiz.id);
                                setEditingId(null);
                              }}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Retirar
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Zona para borrar toda la ficha */}
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-rose-950">Eliminar ficha completa</h3>
                <p className="mt-0.5 text-xs text-rose-800/90">
                  {confirmDeleteFicha
                    ? `¿Confirmas borrar la ficha ${numeroFicha} con sus ${aprendices.length} aprendices y todas sus asistencias?`
                    : `Elimina la ficha ${numeroFicha}, sus aprendices y registros de asistencia de forma permanente.`}
                </p>
              </div>

              {confirmDeleteFicha ? (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={deletingFicha}
                    onClick={handleDeleteEntireFicha}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                  >
                    {deletingFicha ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    {deletingFicha ? 'Borrando...' : 'Sí, borrar ficha'}
                  </button>
                  <button
                    type="button"
                    disabled={deletingFicha}
                    onClick={() => setConfirmDeleteFicha(false)}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteFicha(true)}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Borrar ficha
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
