import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Database,
  Eye,
  FileUp,
  Landmark,
  ListChecks,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import AdminLoginView from './components/AdminLoginView.jsx';
import AprendizPortalView from './components/AprendizPortalView.jsx';
import AsistenciaView from './components/AsistenciaView.jsx';
import BrandMark from './components/BrandMark.jsx';
import CentrosManager from './components/CentrosManager.jsx';
import SupabaseConfigModal from './components/SupabaseConfigModal.jsx';
import ToastContainer from './components/ToastContainer.jsx';
import { getSupabaseClient, getSupabaseConfig } from './lib/supabaseClient.js';
import {
  deleteAsistencia,
  fetchAprendicesByFicha,
  fetchAsistenciasByFecha,
  fetchCentros,
  fetchFichasByCentro,
  getAdminSessionStatus,
  signOutAdmin,
  updateFichaPrograma,
  upsertAsistencia,
} from './services/attendanceService.js';
import { getCurrentLocalTime, getTodayLocalISO } from './utils/dateUtils.js';

const ImportarFichaView = lazy(() => import('./components/ImportarFichaView.jsx'));

const STORAGE_CENTRO_KEY = 'sena_selected_centro_id';
const STORAGE_FICHA_KEY = 'sena_selected_ficha';

const NAV_ITEMS = [
  { id: 'asistencia', label: 'Asistencia', icon: ListChecks },
  { id: 'cargar', label: 'Cargar Ficha', icon: FileUp },
  { id: 'centros', label: 'Centros', icon: Landmark },
];

export default function App() {
  const [viewMode, setViewMode] = useState('aprendiz'); // 'aprendiz' | 'admin'
  const [activeTab, setActiveTab] = useState('asistencia');
  const [configState, setConfigState] = useState(() => getSupabaseConfig());
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  const [adminSession, setAdminSession] = useState({
    checked: false,
    isAdmin: false,
    email: '',
  });

  const [centros, setCentros] = useState([]);
  const [loadingCentros, setLoadingCentros] = useState(false);

  const [selectedCentroId, setSelectedCentroId] = useState(
    () => window.localStorage.getItem(STORAGE_CENTRO_KEY) || ''
  );
  const [fichas, setFichas] = useState([]);
  const [selectedFicha, setSelectedFicha] = useState(
    () => window.localStorage.getItem(STORAGE_FICHA_KEY) || ''
  );
  const [selectedDate, setSelectedDate] = useState(() => getTodayLocalISO());

  const [aprendices, setAprendices] = useState([]);
  const [attendanceMap, setAttendanceMap] = useState({});
  const [savingMap, setSavingMap] = useState({});
  const [loadingAttendance, setLoadingAttendance] = useState(false);

  const [toasts, setToasts] = useState([]);
  const toastTimersRef = useRef(new Map());
  const attendanceMapRef = useRef(attendanceMap);

  useEffect(() => {
    attendanceMapRef.current = attendanceMap;
  }, [attendanceMap]);

  const dismissToast = useCallback((id) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    ({ type = 'info', title, message, duration = 3500 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-1), { id, type, title, message }]);
      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      toastTimersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  // Sincronizar selección en localStorage
  useEffect(() => {
    if (selectedCentroId) {
      window.localStorage.setItem(STORAGE_CENTRO_KEY, selectedCentroId);
    } else {
      window.localStorage.removeItem(STORAGE_CENTRO_KEY);
    }
  }, [selectedCentroId]);

  useEffect(() => {
    if (selectedFicha) {
      window.localStorage.setItem(STORAGE_FICHA_KEY, selectedFicha);
    } else {
      window.localStorage.removeItem(STORAGE_FICHA_KEY);
    }
  }, [selectedFicha]);

  // Verificar sesión de Administrador al iniciar y ante cambios de Auth
  const refreshAdminSession = useCallback(async () => {
    if (!getSupabaseConfig().isConfigured) {
      setAdminSession({ checked: true, isAdmin: false, email: '' });
      return;
    }

    try {
      const status = await getAdminSessionStatus();
      setAdminSession({
        checked: true,
        isAdmin: status.isAdmin,
        email: status.email,
      });
      if (status.isAdmin) {
        setViewMode('admin');
      }
    } catch {
      setAdminSession({ checked: true, isAdmin: false, email: '' });
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) refreshAdminSession();
    }, 0);

    const client = getSupabaseClient();
    const subscription = client
      ? client.auth.onAuthStateChange((event) => {
          if (event === 'SIGNED_OUT') {
            setAdminSession({ checked: true, isAdmin: false, email: '' });
            setViewMode('aprendiz');
          } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
            refreshAdminSession();
          }
        }).data.subscription
      : null;

    return () => {
      active = false;
      clearTimeout(timer);
      subscription?.unsubscribe();
    };
  }, [configState.isConfigured, configState.url, configState.anonKey, refreshAdminSession]);

  // Cargar Centros de Formación (solo Administrador autenticado)
  const loadCentros = useCallback(
    async (preferredCentroId) => {
      if (!getSupabaseConfig().isConfigured || !adminSession.isAdmin) {
        setCentros([]);
        setFichas([]);
        setAprendices([]);
        setAttendanceMap({});
        return;
      }

      setLoadingCentros(true);
      try {
        const data = await fetchCentros();
        setCentros(data);

        setSelectedCentroId((current) => {
          const target = preferredCentroId !== undefined ? preferredCentroId : current;
          if (target && data.some((c) => String(c.id) === String(target))) {
            return String(target);
          }
          if (data.length > 0 && !target) {
            return String(data[0].id);
          }
          if (target && !data.some((c) => String(c.id) === String(target))) {
            return data.length > 0 ? String(data[0].id) : '';
          }
          return '';
        });
      } catch (err) {
        notify({
          type: 'error',
          title: 'Error al conectar con Supabase',
          message: err.message,
          duration: 5000,
        });
      } finally {
        setLoadingCentros(false);
      }
    },
    [adminSession.isAdmin, notify]
  );

  // Cargar Fichas filtradas por el Centro seleccionado
  const loadFichas = useCallback(
    async (centroId, preferredFicha) => {
      if (!centroId || !getSupabaseConfig().isConfigured || !adminSession.isAdmin) {
        setFichas([]);
        setSelectedFicha('');
        return [];
      }

      try {
        const list = await fetchFichasByCentro(centroId);
        setFichas(list);

        setSelectedFicha((current) => {
          const target = preferredFicha !== undefined ? preferredFicha : current;
          if (target && list.some((f) => f.numero_ficha === target)) {
            return target;
          }
          return list.length > 0 ? list[0].numero_ficha : '';
        });
        return list;
      } catch (err) {
        notify({
          type: 'error',
          title: 'Error al cargar fichas',
          message: err.message,
        });
        return [];
      }
    },
    [adminSession.isAdmin, notify]
  );

  // Cargar Aprendices y Asistencias del día para Centro + Ficha + Fecha
  const loadAttendanceData = useCallback(
    async (centroId, ficha, fecha) => {
      if (!centroId || !ficha || !fecha || !getSupabaseConfig().isConfigured || !adminSession.isAdmin) {
        setAprendices([]);
        setAttendanceMap({});
        return;
      }

      setLoadingAttendance(true);
      try {
        const students = await fetchAprendicesByFicha(centroId, ficha);
        setAprendices(students);

        if (students.length === 0) {
          setAttendanceMap({});
          return;
        }

        const records = await fetchAsistenciasByFecha(
          students.map((s) => s.id),
          fecha
        );
        const nextMap = {};
        for (const rec of records) {
          nextMap[rec.aprendiz_id] = rec;
        }
        setAttendanceMap(nextMap);
      } catch (err) {
        notify({
          type: 'error',
          title: 'Error al cargar asistencia',
          message: err.message,
        });
      } finally {
        setLoadingAttendance(false);
      }
    },
    [adminSession.isAdmin, notify]
  );

  useEffect(() => {
    if (!configState.isConfigured || !adminSession.isAdmin) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      if (active) loadCentros();
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [configState.isConfigured, adminSession.isAdmin, loadCentros]);

  useEffect(() => {
    if (!configState.isConfigured || !adminSession.isAdmin || !selectedCentroId) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      if (active) loadFichas(selectedCentroId);
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [configState.isConfigured, adminSession.isAdmin, selectedCentroId, loadFichas]);

  useEffect(() => {
    if (
      !configState.isConfigured ||
      !adminSession.isAdmin ||
      !selectedCentroId ||
      !selectedFicha ||
      !selectedDate
    ) {
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      if (active) loadAttendanceData(selectedCentroId, selectedFicha, selectedDate);
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    configState.isConfigured,
    adminSession.isAdmin,
    selectedCentroId,
    selectedFicha,
    selectedDate,
    loadAttendanceData,
  ]);

  const handleSelectCentro = (nextCentroId) => {
    setSelectedCentroId(nextCentroId);
    if (!nextCentroId) {
      setFichas([]);
      setSelectedFicha('');
      setAprendices([]);
      setAttendanceMap({});
    }
  };

  const handleSelectFicha = (nextFicha) => {
    setSelectedFicha(nextFicha);
    if (!nextFicha) {
      setAprendices([]);
      setAttendanceMap({});
    }
  };

  const handleMarkStatus = async (aprendiz, estado) => {
    const horaRegistro = getCurrentLocalTime();
    const previousRecord = attendanceMapRef.current[aprendiz.id];

    setSavingMap((prev) => ({ ...prev, [aprendiz.id]: estado }));
    setAttendanceMap((prev) => ({
      ...prev,
      [aprendiz.id]: {
        ...(previousRecord || {}),
        aprendiz_id: aprendiz.id,
        fecha: selectedDate,
        estado,
        hora_registro: horaRegistro,
      },
    }));

    try {
      const saved = await upsertAsistencia({
        aprendizId: aprendiz.id,
        fecha: selectedDate,
        estado,
        horaRegistro,
      });

      setAttendanceMap((prev) => ({
        ...prev,
        [aprendiz.id]: saved,
      }));
      notify({
        type: 'success',
        title: `${estado} · ${aprendiz.nombre}`,
        message: `Registrado a las ${horaRegistro.slice(0, 5)}`,
        duration: 2200,
      });
    } catch (err) {
      setAttendanceMap((prev) => {
        const next = { ...prev };
        if (previousRecord) next[aprendiz.id] = previousRecord;
        else delete next[aprendiz.id];
        return next;
      });
      notify({
        type: 'error',
        title: 'No se pudo guardar en Supabase',
        message: err.message,
      });
    } finally {
      setSavingMap((prev) => {
        const next = { ...prev };
        delete next[aprendiz.id];
        return next;
      });
    }
  };

  const handleClearStatus = async (aprendiz) => {
    const previousRecord = attendanceMapRef.current[aprendiz.id];
    if (!previousRecord) return;

    setSavingMap((prev) => ({ ...prev, [aprendiz.id]: 'clearing' }));
    setAttendanceMap((prev) => {
      const next = { ...prev };
      delete next[aprendiz.id];
      return next;
    });

    try {
      await deleteAsistencia(aprendiz.id, selectedDate);
      notify({
        type: 'info',
        title: 'Marca eliminada',
        message: `${aprendiz.nombre} volvió a estado Pendiente.`,
        duration: 2200,
      });
    } catch (err) {
      setAttendanceMap((prev) => ({ ...prev, [aprendiz.id]: previousRecord }));
      notify({
        type: 'error',
        title: 'Error al limpiar marca',
        message: err.message,
      });
    } finally {
      setSavingMap((prev) => {
        const next = { ...prev };
        delete next[aprendiz.id];
        return next;
      });
    }
  };

  const handleUpdatePrograma = async (nuevoPrograma) => {
    try {
      const savedPrograma = await updateFichaPrograma(
        selectedCentroId,
        selectedFicha,
        nuevoPrograma
      );
      setFichas((prev) =>
        prev.map((f) =>
          f.numero_ficha === selectedFicha
            ? { ...f, programa_formativo: savedPrograma }
            : f
        )
      );
      setAprendices((prev) =>
        prev.map((a) => ({ ...a, programa_formativo: savedPrograma || null }))
      );
      notify({
        type: 'success',
        title: 'Programa formativo actualizado',
        message: savedPrograma || 'Se limpió el nombre del programa.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al guardar programa',
        message: err.message,
      });
      throw err;
    }
  };

  const handleFichaUpdated = async (nextFichaNumber) => {
    const updatedFichas = (await loadFichas(selectedCentroId, nextFichaNumber)) || [];
    const exists = updatedFichas.some((f) => f.numero_ficha === nextFichaNumber);
    const targetFicha = exists ? nextFichaNumber : updatedFichas[0]?.numero_ficha || '';
    setSelectedFicha(targetFicha);
    if (targetFicha) {
      await loadAttendanceData(selectedCentroId, targetFicha, selectedDate);
    } else {
      setAprendices([]);
      setAttendanceMap({});
    }
  };

  const handleFichaDeleted = async () => {
    const remainingFichas = (await loadFichas(selectedCentroId, '')) || [];
    const nextFicha = remainingFichas[0]?.numero_ficha || '';
    setSelectedFicha(nextFicha);
    if (nextFicha) {
      await loadAttendanceData(selectedCentroId, nextFicha, selectedDate);
    } else {
      setAprendices([]);
      setAttendanceMap({});
    }
  };

  const handleImportCompleted = async ({ centroId, ficha }) => {
    setSelectedCentroId(String(centroId));
    await loadFichas(String(centroId), ficha);
    setSelectedFicha(ficha);
    await loadAttendanceData(String(centroId), ficha, selectedDate);
    setActiveTab('asistencia');
  };

  const handleCentroCreated = (created) => {
    setCentros((prev) =>
      [...prev, created].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    );
  };

  const handleAdminLoginSuccess = async (session) => {
    setAdminSession({ checked: true, isAdmin: true, email: session.email });
    setViewMode('admin');
  };

  const handleAdminLogout = async () => {
    await signOutAdmin();
    setAdminSession({ checked: true, isAdmin: false, email: '' });
    setCentros([]);
    setFichas([]);
    setAprendices([]);
    setAttendanceMap({});
    setViewMode('aprendiz');
    notify({
      type: 'info',
      title: 'Sesión cerrada',
      message: 'Volviste a la pantalla pública de Aprendiz.',
    });
  };

  const handleConfigUpdated = () => {
    const nextConfig = getSupabaseConfig();
    setConfigState(nextConfig);
    setCentros([]);
    setFichas([]);
    setAprendices([]);
    setAttendanceMap({});
    refreshAdminSession();
  };

  const isAdminActive = adminSession.isAdmin && viewMode === 'admin';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Header superior */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight text-slate-950 sm:text-lg">
                Control de Asistencia
              </h1>
              <p className="truncate text-[11px] font-medium text-slate-500">
                {isAdminActive
                  ? 'Panel Administrador · SENA'
                  : 'Consulta de Aprendiz (Solo lectura) · SENA'}
              </p>
            </div>
          </div>

          {/* Navegación Desktop solo en Panel Administrador */}
          {isAdminActive && (
            <nav aria-label="Navegación principal" className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Controles de rol y configuración */}
          <div className="flex shrink-0 items-center gap-2">
            {adminSession.isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => setViewMode(isAdminActive ? 'aprendiz' : 'admin')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {isAdminActive ? (
                    <>
                      <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span className="hidden sm:inline">Vista Aprendiz</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" strokeWidth={1.75} />
                      <span>Panel Admin</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsConfigOpen(true)}
                  aria-label="Configuración de Supabase"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      configState.isConfigured ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                  />
                  <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>

                <button
                  type="button"
                  onClick={handleAdminLogout}
                  aria-label="Cerrar sesión de administrador"
                  title="Cerrar sesión"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span className="hidden sm:inline">Salir</span>
                </button>
              </>
            ) : (
              <>
                {!configState.isConfigured && (
                  <button
                    type="button"
                    onClick={() => setIsConfigOpen(true)}
                    aria-label="Configurar base de datos"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-950 transition hover:bg-amber-100"
                  >
                    <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                    <span className="hidden sm:inline">Configurar BD</span>
                    <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setViewMode(viewMode === 'admin' ? 'aprendiz' : 'admin')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                    viewMode === 'admin'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {viewMode === 'admin' ? (
                    <>
                      <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Vista Aprendiz</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
                      <span>Administrador</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Contenido principal */}
      <main
        className={`mx-auto max-w-6xl px-3.5 pt-4 sm:px-6 ${
          isAdminActive ? 'pb-28 md:pb-10' : 'pb-10'
        }`}
      >
        {!configState.isConfigured && (
          <div className="mb-4 flex flex-col justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-white text-amber-800">
                <Database className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-amber-950 sm:text-base">
                  Conecta tu proyecto de Supabase
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-amber-900/90">
                  Configura <code className="font-mono font-semibold">VITE_SUPABASE_URL</code> y{' '}
                  <code className="font-mono font-semibold">VITE_SUPABASE_ANON_KEY</code> o pega tus credenciales manualmente para empezar.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsConfigOpen(true)}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
              Configurar y ver SQL
            </button>
          </div>
        )}

        {viewMode === 'aprendiz' ? (
          <AprendizPortalView isSupabaseReady={configState.isConfigured} notify={notify} />
        ) : !adminSession.isAdmin ? (
          <AdminLoginView
            isSupabaseReady={configState.isConfigured}
            onOpenConfig={() => setIsConfigOpen(true)}
            onLoginSuccess={handleAdminLoginSuccess}
            onBackToAprendiz={() => setViewMode('aprendiz')}
            notify={notify}
          />
        ) : (
          <>
            {activeTab === 'asistencia' && (
              <AsistenciaView
                centros={centros}
                selectedCentroId={selectedCentroId}
                onSelectCentro={handleSelectCentro}
                fichas={fichas}
                selectedFicha={selectedFicha}
                onSelectFicha={handleSelectFicha}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                aprendices={aprendices}
                attendanceMap={attendanceMap}
                savingMap={savingMap}
                loadingData={loadingAttendance || loadingCentros}
                onMarkStatus={handleMarkStatus}
                onClearStatus={handleClearStatus}
                onUpdatePrograma={handleUpdatePrograma}
                onFichaUpdated={handleFichaUpdated}
                onFichaDeleted={handleFichaDeleted}
                onRefresh={() => loadAttendanceData(selectedCentroId, selectedFicha, selectedDate)}
                onGoToImport={() => setActiveTab('cargar')}
                onGoToCentros={() => setActiveTab('centros')}
                notify={notify}
              />
            )}

            {activeTab === 'cargar' && (
              <Suspense
                fallback={
                  <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-slate-200 bg-white">
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                  </div>
                }
              >
                <ImportarFichaView
                  centros={centros}
                  selectedCentroId={selectedCentroId}
                  onSelectCentro={handleSelectCentro}
                  fichas={fichas}
                  onCentroCreated={handleCentroCreated}
                  onImportCompleted={handleImportCompleted}
                  notify={notify}
                  isSupabaseReady={configState.isConfigured}
                  onOpenConfig={() => setIsConfigOpen(true)}
                />
              </Suspense>
            )}

            {activeTab === 'centros' && (
              <CentrosManager
                centros={centros}
                selectedCentroId={selectedCentroId}
                onSelectCentro={handleSelectCentro}
                onCentrosChanged={loadCentros}
                onGoToAttendance={() => setActiveTab('asistencia')}
                onGoToImport={() => setActiveTab('cargar')}
                loading={loadingCentros}
                notify={notify}
                isSupabaseReady={configState.isConfigured}
                onOpenConfig={() => setIsConfigOpen(true)}
              />
            )}
          </>
        )}
      </main>

      {/* Barra de navegación inferior para uso con una mano en móviles (solo Administrador) */}
      {isAdminActive && (
        <nav
          aria-label="Navegación móvil"
          className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-2 pt-1.5 backdrop-blur-md md:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 ${isActive ? 'text-emerald-700' : ''}`}
                    strokeWidth={isActive ? 2 : 1.75}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {isConfigOpen && (
        <SupabaseConfigModal
          onClose={() => setIsConfigOpen(false)}
          onConfigured={handleConfigUpdated}
          notify={notify}
        />
      )}
    </div>
  );
}
