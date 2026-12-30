import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  deletePerfilUsuario,
  fetchPerfilesUsuarios,
  updatePerfilRol,
  upsertPerfilUsuario,
} from '../services/attendanceService.js';
import { normalizeSearchText } from '../utils/dateUtils.js';
import PorteriaLinksPanel from './PorteriaLinksPanel.jsx';

const ROLE_META = {
  superadmin: {
    label: 'Superadmin',
    badge: 'border-violet-200 bg-violet-50 text-violet-900',
    desc: 'Acceso total + asigna permisos',
  },
  administrador: {
    label: 'Administrador',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    desc: 'Fichas, asistencia y excusas',
  },
  aprendiz: {
    label: 'Aprendiz',
    badge: 'border-slate-200 bg-slate-100 text-slate-700',
    desc: 'Solo lectura básica',
  },
};

export default function PermisosManager({ currentEmail, sedes = [], notify }) {
  const [perfiles, setPerfiles] = useState([]);
  const [loading, setLoading] = useState(false);

  const [email, setEmail] = useState('');
  const [rol, setRol] = useState('administrador');
  const [nombre, setNombre] = useState('');
  const [documento, setDocumento] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [updatingEmail, setUpdatingEmail] = useState('');
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState('');
  const [deletingEmail, setDeletingEmail] = useState('');

  const loadPerfiles = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchPerfilesUsuarios();
      setPerfiles(list);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al cargar permisos',
        message: err.message,
      });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadPerfiles();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadPerfiles]);

  const superadminCount = useMemo(
    () => perfiles.filter((p) => p.rol === 'superadmin').length,
    [perfiles]
  );

  const filteredPerfiles = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    if (!q) return perfiles;
    return perfiles.filter(
      (p) =>
        normalizeSearchText(p.email).includes(q) ||
        normalizeSearchText(p.nombre).includes(q) ||
        String(p.documento ?? '').includes(q) ||
        normalizeSearchText(p.rol).includes(q)
    );
  }, [perfiles, searchQuery]);

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    setSavingNew(true);
    try {
      const saved = await upsertPerfilUsuario({ email, rol, nombre, documento });
      setPerfiles((prev) => {
        const rest = prev.filter((p) => p.email !== saved.email);
        return [saved, ...rest];
      });
      setEmail('');
      setNombre('');
      setDocumento('');
      notify({
        type: 'success',
        title: 'Permiso guardado',
        message: `${saved.email} ahora tiene rol ${ROLE_META[saved.rol]?.label || saved.rol}.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'No se pudo asignar el permiso',
        message: err.message,
      });
    } finally {
      setSavingNew(false);
    }
  };

  const handleChangeRol = async (targetPerfil, nextRol) => {
    if (targetPerfil.rol === nextRol) return;
    if (
      targetPerfil.email.toLowerCase() === currentEmail.toLowerCase() &&
      targetPerfil.rol === 'superadmin' &&
      nextRol !== 'superadmin' &&
      superadminCount <= 1
    ) {
      notify({
        type: 'warning',
        title: 'Acción bloqueada',
        message: 'No puedes quitarte el rol Superadmin siendo el único en el sistema.',
      });
      return;
    }

    setUpdatingEmail(targetPerfil.email);
    try {
      const updated = await updatePerfilRol(targetPerfil.email, nextRol);
      setPerfiles((prev) =>
        prev.map((p) => (p.email === updated.email ? updated : p))
      );
      notify({
        type: 'success',
        title: 'Rol actualizado',
        message: `${updated.email} → ${ROLE_META[updated.rol]?.label || updated.rol}`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al cambiar rol',
        message: err.message,
      });
    } finally {
      setUpdatingEmail('');
    }
  };

  const handleDelete = async (targetEmail) => {
    if (targetEmail.toLowerCase() === currentEmail.toLowerCase()) {
      notify({
        type: 'warning',
        title: 'Acción bloqueada',
        message: 'No puedes eliminar tu propio permiso mientras estás conectado.',
      });
      return;
    }

    setDeletingEmail(targetEmail);
    try {
      await deletePerfilUsuario(targetEmail);
      setPerfiles((prev) => prev.filter((p) => p.email !== targetEmail));
      setConfirmDeleteEmail('');
      notify({
        type: 'info',
        title: 'Permiso eliminado',
        message: `${targetEmail} ya no tiene acceso privilegiado.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al eliminar',
        message: err.message,
      });
    } finally {
      setDeletingEmail('');
    }
  };

  return (
    <div className="space-y-4">
      {/* Asignar o pre-autorizar permiso */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-950">Gestión de Permisos y Roles</h2>
            <p className="text-xs text-slate-500 sm:text-sm">
              Otorga acceso de Administrador, Aprendiz o Superadmin por correo electrónico.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-900">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            Superadmin
          </span>
        </div>

        <form onSubmit={handleAssignSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label htmlFor="perm-email" className="mb-1 block text-xs font-semibold text-slate-700">
              Correo electrónico
            </label>
            <input
              id="perm-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="instructor@sena.edu.co"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="perm-rol" className="mb-1 block text-xs font-semibold text-slate-700">
              Rol asignado
            </label>
            <select
              id="perm-rol"
              value={rol}
              onChange={(e) => setRol(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-700"
            >
              <option value="administrador">Administrador (Instructor)</option>
              <option value="aprendiz">Aprendiz (Solo lectura)</option>
              <option value="superadmin">Superadmin (Da permisos)</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="perm-nombre" className="mb-1 block text-xs font-semibold text-slate-700">
              Nombre (opcional)
            </label>
            <input
              id="perm-nombre"
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre completo"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="perm-doc" className="mb-1 block text-xs font-semibold text-slate-700">
              Documento (opc.)
            </label>
            <input
              id="perm-doc"
              type="text"
              inputMode="numeric"
              value={documento}
              onChange={(e) => setDocumento(e.target.value.replace(/\D/g, ''))}
              placeholder="Cédula / TI"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 outline-none focus:border-emerald-700"
            />
          </div>

          <div className="flex flex-col items-stretch justify-between gap-2 pt-1 sm:flex-row sm:items-center md:col-span-12">
            <p className="text-[11px] text-slate-500">
              Si agregas el correo antes de que la persona cree su cuenta en <strong>Crear cuenta</strong>, heredará este rol al instante.
            </p>
            <button
              type="submit"
              disabled={savingNew}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {savingNew ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" strokeWidth={2} />
              )}
              Guardar permiso
            </button>
          </div>
        </form>
      </section>

      {/* Listado de usuarios y roles */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Usuarios registrados ({perfiles.length})
          </h3>
          <div className="flex gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar correo, nombre o rol..."
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-emerald-700"
              />
            </div>
            <button
              type="button"
              onClick={loadPerfiles}
              disabled={loading}
              aria-label="Actualizar lista de permisos"
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {loading && perfiles.length === 0 ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : filteredPerfiles.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
            No se encontraron usuarios para el filtro actual.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
            {filteredPerfiles.map((perfil) => {
              const meta = ROLE_META[perfil.rol] || ROLE_META.aprendiz;
              const isSelf = perfil.email.toLowerCase() === currentEmail.toLowerCase();
              const isUpdating = updatingEmail === perfil.email;
              const isConfirmingDelete = confirmDeleteEmail === perfil.email;

              return (
                <div
                  key={perfil.email}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-950">{perfil.email}</p>
                      {isSelf && (
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          Tú
                        </span>
                      )}
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    {(perfil.nombre || perfil.documento) && (
                      <p className="mt-0.5 text-xs text-slate-500">
                        {perfil.nombre || 'Sin nombre'}
                        {perfil.documento ? ` · Doc. ${perfil.documento}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Cambiar rol de ${perfil.email}`}
                      disabled={isUpdating || (isSelf && superadminCount <= 1)}
                      value={perfil.rol}
                      onChange={(e) => handleChangeRol(perfil, e.target.value)}
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-700 disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      <option value="aprendiz">Aprendiz</option>
                      <option value="administrador">Administrador</option>
                      <option value="superadmin">Superadmin</option>
                    </select>

                    {!isSelf &&
                      (isConfirmingDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingEmail === perfil.email}
                            onClick={() => handleDelete(perfil.email)}
                            className="min-h-[38px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            {deletingEmail === perfil.email ? 'Eliminando...' : 'Confirmar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEmail('')}
                            className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs text-slate-600"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteEmail(perfil.email)}
                          aria-label={`Eliminar permiso de ${perfil.email}`}
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 transition hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <PorteriaLinksPanel sedes={sedes} notify={notify} />
    </div>
  );
}
