import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  DoorOpen,
  ExternalLink,
  KeyRound,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  createPorteriaToken,
  deletePorteriaToken,
  fetchPorteriaTokens,
  regeneratePorteriaToken,
  togglePorteriaToken,
} from '../services/attendanceService.js';

function buildPorteriaUrl(token) {
  if (typeof window === 'undefined') return `/?porteria=${token}`;
  return `${window.location.origin}/?porteria=${encodeURIComponent(token)}`;
}

function formatLastUsed(iso) {
  if (!iso) return 'Sin usos aún';
  try {
    return new Date(iso).toLocaleString('es-CO', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Registrado';
  }
}

export default function PorteriaLinksPanel({ sedes = [], notify }) {
  const [tokens, setTokens] = useState([]);
  const [loading, setLoading] = useState(false);
  const [needsMigration, setNeedsMigration] = useState(false);

  const [newNombre, setNewNombre] = useState('Portería Principal');
  const [newSedeId, setNewSedeId] = useState('');
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const loadTokens = useCallback(async () => {
    setLoading(true);
    setNeedsMigration(false);
    try {
      const list = await fetchPorteriaTokens();
      setTokens(list);
    } catch (err) {
      if (String(err.message || '').includes('migración') || String(err.message || '').includes('actualizarse')) {
        setNeedsMigration(true);
      } else {
        notify({
          type: 'error',
          title: 'Error al cargar enlaces de portería',
          message: err.message,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadTokens();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadTokens]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const selectedSede = sedes.find((s) => String(s.id) === String(newSedeId));
      const finalNombre =
        newNombre.trim() ||
        (selectedSede ? `Portería ${selectedSede.nombre}` : 'Portería Principal');
      const created = await createPorteriaToken(finalNombre, newSedeId || null);
      setTokens((prev) => [created, ...prev]);
      setNewNombre('');
      setNewSedeId('');
      notify({
        type: 'success',
        title: 'Enlace de portería creado',
        message: 'Cópialo y ábrelo en el equipo o celular de portería.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo crear el enlace',
        message: err.message,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (item) => {
    const url = buildPorteriaUrl(item.token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      notify({
        type: 'success',
        title: 'Enlace copiado',
        message: 'Ábrelo en el equipo de portería y guárdalo como acceso directo.',
        duration: 2600,
      });
      setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 2200);
    } catch {
      notify({
        type: 'info',
        title: 'Copia manual',
        message: url,
        duration: 5000,
      });
    }
  };

  const handleRegenerate = async (item) => {
    setBusyId(item.id);
    try {
      const updated = await regeneratePorteriaToken(item.id);
      setTokens((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      notify({
        type: 'success',
        title: 'Llave regenerada',
        message: 'El enlace anterior dejó de funcionar. Copia el nuevo enlace para portería.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo regenerar',
        message: err.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (item) => {
    setBusyId(item.id);
    try {
      const updated = await togglePorteriaToken(item.id, !item.activo);
      setTokens((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      notify({
        type: 'info',
        title: updated.activo ? 'Enlace activado' : 'Enlace desactivado',
        message: updated.activo
          ? `${updated.nombre} ya puede registrar ingresos.`
          : `${updated.nombre} quedó bloqueado temporalmente.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo cambiar el estado',
        message: err.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id) => {
    setBusyId(id);
    try {
      await deletePorteriaToken(id);
      setTokens((prev) => prev.filter((t) => t.id !== id));
      setConfirmDeleteId(null);
      notify({
        type: 'info',
        title: 'Enlace eliminado',
        message: 'El acceso de portería fue revocado permanentemente.',
      });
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

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
            <DoorOpen className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-950">Portería</h3>
            <p className="text-xs text-slate-500">
              Genera un enlace directo sin inicio de sesión. Ábrelo una sola vez en el celular o PC
              de portería y guárdalo como acceso directo: solo se ingresa el documento y se presiona
              Enviar.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadTokens}
          disabled={loading}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {needsMigration ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
          <p className="font-semibold">Falta actualizar la base de datos en Supabase</p>
          <p className="mt-1 text-amber-800">
            Ejecuta el script actualizado <span className="font-mono">supabase/migration.sql</span>{' '}
            en el SQL Editor de Supabase para habilitar la tabla de ingresos de portería y sus
            enlaces seguros.
          </p>
        </div>
      ) : (
        <>
          <form onSubmit={handleCreate} className="mb-4 flex flex-col gap-2 sm:flex-row">
            {sedes.length > 0 && (
              <select
                aria-label="Sede para este enlace de portería"
                value={newSedeId}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewSedeId(val);
                  const found = sedes.find((s) => String(s.id) === val);
                  if (found) {
                    setNewNombre(`Portería ${found.nombre}`);
                  }
                }}
                className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none sm:w-44"
              >
                <option value="">Sede (opcional)</option>
                {sedes.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              value={newNombre}
              onChange={(e) => setNewNombre(e.target.value)}
              placeholder="Ej. Portería Occidente, Portería CLEM..."
              aria-label="Nombre del punto de acceso"
              className="min-h-[42px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
            />
            <button
              type="submit"
              disabled={creating}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" strokeWidth={2} />
              )}
              Crear enlace de portería
            </button>
          </form>

          {loading && tokens.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
              Cargando enlaces de portería...
            </div>
          ) : tokens.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center text-xs text-slate-500">
              Aún no hay enlaces de portería creados. Crea el primero arriba para habilitar el
              acceso directo en portería.
            </div>
          ) : (
            <div className="space-y-2.5">
              {tokens.map((item) => {
                const url = buildPorteriaUrl(item.token);
                const isBusy = busyId === item.id;
                const isConfirming = confirmDeleteId === item.id;

                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{item.nombre}</span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              item.activo
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-300 bg-slate-200 text-slate-600'
                            }`}
                          >
                            {item.activo ? 'Activo' : 'Desactivado'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Último uso: {formatLastUsed(item.ultimo_uso)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copiar enlace
                            </>
                          )}
                        </button>

                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Abrir
                        </a>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRegenerate(item)}
                          title="Regenerar llave (invalida el enlace anterior)"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Regenerar
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggle(item)}
                          title={item.activo ? 'Desactivar enlace' : 'Activar enlace'}
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>

                        {isConfirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(item.id)}
                              className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              Confirmar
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
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={`Eliminar enlace ${item.nombre}`}
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="mt-2 truncate rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-600 select-all">
                      {url}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
