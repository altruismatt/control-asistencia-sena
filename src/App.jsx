import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  Database,
  DoorOpen,
  Eye,
  FileCheck2,
  FileUp,
  ListChecks,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import AprendizPortalView from './components/AprendizPortalView.jsx';
import AsistenciaView from './components/AsistenciaView.jsx';
import AuthLoginView from './components/AuthLoginView.jsx';
import BrandMark from './components/BrandMark.jsx';
import GuiaUsuarioView from './components/GuiaUsuarioView.jsx';
import PermisosManager from './components/PermisosManager.jsx';
import PorteriaKioskView from './components/PorteriaKioskView.jsx';
import ResetPasswordView from './components/ResetPasswordView.jsx';
import SedesManager from './components/SedesManager.jsx';
import SupabaseConfigModal from './components/SupabaseConfigModal.jsx';
import ToastContainer from './components/ToastContainer.jsx';
import { getSupabaseClient, getSupabaseConfig } from './lib/supabaseClient.js';
import {
  deleteAsistencia,
  fetchAprendicesByFicha,
  fetchAsistenciasByFecha,
  fetchExcusasByAprendicesAndFecha,
  fetchFichas,
  fetchIngresosPorteriaByFecha,
  fetchPendingExcusasCount,
  fetchPendingPermisosSalidaCount,
  fetchSedes,
  getCurrentUserSession,
  signOutUser,
  updateFichaPrograma,
  updateFichaSede,
  upsertAsistencia,
} from './services/attendanceService.js';
import { parseAuthCallbackParams } from './utils/authUrl.js';
import { getCurrentLocalTime, getTodayLocalISO } from './utils/dateUtils.js';

const ImportarFichaView = lazy(() => import('./components/ImportarFichaView.jsx'));
const ExcusasView = lazy(() => import('./components/ExcusasView.jsx'));
const ReportePorteriaView = lazy(() => import('./components/ReportePorteriaView.jsx'));
const PermisosSalidaView = lazy(() => import('./components/PermisosSalidaView.jsx'));

const STORAGE_FICHA_KEY = 'sena_selected_ficha';
const STORAGE_SEDE_KEY = 'sena_selected_sede';

const BASE_ADMIN_NAV = [
  { id: 'asistencia', label: 'Asistencia', icon: ListChecks },
  { id: 'porteria', label: 'Reporte Portería', mobileLabel: 'Portería', icon: DoorOpen },
  { id: 'salidas', label: 'Permisos Salida', mobileLabel: 'Salidas', icon: LogOut },
  { id: 'cargar', label: 'Cargar Ficha', mobileLabel: 'Cargar', icon: FileUp },
  { id: 'sedes', label: 'Sedes', icon: Building2 },
  { id: 'excusas', label: 'Excusas', icon: FileCheck2 },
];

export default function App() {
  const porteriaToken =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('porteria')?.trim() || ''
      : '';

  if (porteriaToken) {
    return <PorteriaKioskView token={porteriaToken} />;
  }

  return <MainApp />;
}

function MainApp() {
  const initialAuthCallback = useMemo(() => {
    if (typeof window === 'undefined') {
      return { isRecovery: false, hasError: false, errorCode: '', errorMessage: '' };
    }
    return parseAuthCallbackParams(window.location.hash, window.location.search);
  }, []);

  const [authScreenMode, setAuthScreenMode] = useState('login'); // 'login' | 'quick-lookup'
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(
    () => initialAuthCallback.isRecovery
  );
  const [authUrlFeedback, setAuthUrlFeedback] = useState(() =>
    initialAuthCallback.hasError
      ? { type: 'error', message: initialAuthCallback.errorMessage }
      : null
  );
  const [adminPreviewAprendiz, setAdminPreviewAprendiz] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState('asistencia');
  const [configState, setConfigState] = useState(() => getSupabaseConfig());
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  const [userSession, setUserSession] = useState({
    checked: false,
    isAuthenticated: false,
    email: '',
    rol: '', // 'superadmin' | 'administrador' | 'aprendiz'
    nombre: '',
    documento: '',
  });

  const [sedes, setSedes] = useState([]);
  const [loadingSedes, setLoadingSedes] = useState(false);
  const [selectedSedeId, setSelectedSedeId] = useState(
    () => window.localStorage.getItem(STORAGE_SEDE_KEY) || 'ALL'
  );

  const [fichas, setFichas] = useState([]);
  const [loadingFichas, setLoadingFichas] = useState(false);
  const [selectedFicha, setSelectedFicha] = useState(
    () => window.localStorage.getItem(STORAGE_FICHA_KEY) || ''
  );
  const [selectedDate, setSelectedDate] = useState(() => getTodayLocalISO());

  const [aprendices, setAprendices] = useState([]);
  const [attendanceMap, setAttendanceMap] = useState({});
  const [excusasMap, setExcusasMap] = useState({});
  const [porteriaMap, setPorteriaMap] = useState({});
  const [pendingExcusasCount, setPendingExcusasCount] = useState(0);
  const [pendingSalidasCount, setPendingSalidasCount] = useState(0);
  const [savingMap, setSavingMap] = useState({});
  const [loadingAttendance, setLoadingAttendance] = useState(false);

  const [toasts, setToasts] = useState([]);
  const toastTimersRef = useRef(new Map());
  const attendanceMapRef = useRef(attendanceMap);

  useEffect(() => {
    attendanceMapRef.current = attendanceMap;
  }, [attendanceMap]);

  const isSuperadmin = userSession.isAuthenticated && userSession.rol === 'superadmin';
  const isAdminRole =
    userSession.isAuthenticated &&
    (userSession.rol === 'superadmin' || userSession.rol === 'administrador');
  const showAdminDashboard = isAdminRole && !adminPreviewAprendiz && !isPasswordRecovery;

  const navItems = useMemo(() => {
    if (!isSuperadmin) return BASE_ADMIN_NAV;
    return [
      ...BASE_ADMIN_NAV,
      { id: 'permisos', label: 'Permisos', icon: ShieldCheck },
    ];
  }, [isSuperadmin]);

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
    if (selectedSedeId) window.localStorage.setItem(STORAGE_SEDE_KEY, selectedSedeId);
    else window.localStorage.removeItem(STORAGE_SEDE_KEY);
  }, [selectedSedeId]);

  useEffect(() => {
    if (selectedFicha) {
      window.localStorage.setItem(STORAGE_FICHA_KEY, selectedFicha);
    } else {
      window.localStorage.removeItem(STORAGE_FICHA_KEY);
    }
  }, [selectedFicha]);

  // Verificar sesión y rol actual en Supabase Auth
  const refreshUserSession = useCallback(async () => {
    if (!getSupabaseConfig().isConfigured) {
      setUserSession({
        checked: true,
        isAuthenticated: false,
        email: '',
        rol: '',
        nombre: '',
        documento: '',
      });
      return;
    }

    try {
      const status = await getCurrentUserSession();
      setUserSession({
        checked: true,
        ...status,
      });
    } catch (err) {
      setUserSession({
        checked: true,
        isAuthenticated: false,
        email: '',
        rol: '',
        nombre: '',
        documento: '',
      });
      notify({
        type: 'error',
        title: 'Error de sesión',
        message: err.message,
      });
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      refreshUserSession();
      if (initialAuthCallback.hasError) {
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', window.location.pathname);
        }
        notify({
          type: 'error',
          title: 'Enlace expirado o no válido',
          message: initialAuthCallback.errorMessage,
          duration: 5000,
        });
      }
    }, 0);

    const client = getSupabaseClient();
    const subscription = client
      ? client.auth.onAuthStateChange((event) => {
          if (event === 'PASSWORD_RECOVERY') {
            setIsPasswordRecovery(true);
            setShowGuide(false);
            refreshUserSession();
          } else if (event === 'SIGNED_OUT') {
            setIsPasswordRecovery(false);
            setUserSession({
              checked: true,
              isAuthenticated: false,
              email: '',
              rol: '',
              nombre: '',
              documento: '',
            });
            setAdminPreviewAprendiz(false);
          } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
            refreshUserSession();
          }
        }).data.subscription
      : null;

    return () => {
      active = false;
      clearTimeout(timer);
      subscription?.unsubscribe();
    };
  }, [
    configState.isConfigured,
    configState.url,
    configState.anonKey,
    initialAuthCallback.hasError,
    initialAuthCallback.errorMessage,
    notify,
    refreshUserSession,
  ]);

  // Cargar Sedes
  const loadSedes = useCallback(async () => {
    if (!getSupabaseConfig().isConfigured || !isAdminRole) {
      setSedes([]);
      return [];
    }
    setLoadingSedes(true);
    try {
      const list = await fetchSedes();
      setSedes(list);
      setSelectedSedeId((current) => {
        if (!current || current === 'ALL') return 'ALL';
        return list.some((s) => String(s.id) === String(current)) ? current : 'ALL';
      });
      return list;
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al cargar sedes',
        message: err.message,
      });
      return [];
    } finally {
      setLoadingSedes(false);
    }
  }, [isAdminRole, notify]);

  // Cargar Fichas filtradas por Sede seleccionada
  const loadFichas = useCallback(
    async (preferredFicha, overrideSedeId) => {
      if (!getSupabaseConfig().isConfigured || !isAdminRole) {
        setFichas([]);
        setSelectedFicha('');
        setAprendices([]);
        setAttendanceMap({});
        return [];
      }

      const effectiveSede = overrideSedeId !== undefined ? overrideSedeId : selectedSedeId;

      setLoadingFichas(true);
      try {
        const list = await fetchFichas(effectiveSede);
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
          title: 'Error al conectar con Supabase',
          message: err.message,
          duration: 5000,
        });
        return [];
      } finally {
        setLoadingFichas(false);
      }
    },
    [isAdminRole, notify, selectedSedeId]
  );

  // Cargar Aprendices y Asistencias del día para Ficha + Fecha
  const loadAttendanceData = useCallback(
    async (ficha, fecha) => {
      if (!ficha || !fecha || !getSupabaseConfig().isConfigured || !isAdminRole) {
        setAprendices([]);
        setAttendanceMap({});
        setExcusasMap({});
        setPorteriaMap({});
        return;
      }

      setLoadingAttendance(true);
      try {
        const students = await fetchAprendicesByFicha(ficha);
        setAprendices(students);

        if (students.length === 0) {
          setAttendanceMap({});
          setExcusasMap({});
          setPorteriaMap({});
          return;
        }

        const studentIds = students.map((s) => s.id);
        const [records, excusasDelDia, porteriaDelDia] = await Promise.all([
          fetchAsistenciasByFecha(studentIds, fecha),
          fetchExcusasByAprendicesAndFecha(studentIds, fecha),
          fetchIngresosPorteriaByFecha(studentIds, fecha),
        ]);

        const nextMap = {};
        for (const rec of records) {
          nextMap[rec.aprendiz_id] = rec;
        }
        setAttendanceMap(nextMap);
        setExcusasMap(excusasDelDia);
        setPorteriaMap(porteriaDelDia);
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
    [isAdminRole, notify]
  );

  const loadPendingExcusasCount = useCallback(async () => {
    if (!getSupabaseConfig().isConfigured || !isAdminRole) {
      setPendingExcusasCount(0);
      setPendingSalidasCount(0);
      return;
    }
    const [excusasCount, salidasCount] = await Promise.all([
      fetchPendingExcusasCount(),
      fetchPendingPermisosSalidaCount(),
    ]);
    setPendingExcusasCount(excusasCount);
    setPendingSalidasCount(salidasCount);
  }, [isAdminRole]);

  useEffect(() => {
    if (!configState.isConfigured || !isAdminRole) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      if (active) {
        loadSedes();
        loadPendingExcusasCount();
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [configState.isConfigured, isAdminRole, loadSedes, loadPendingExcusasCount]);

  useEffect(() => {
    if (!configState.isConfigured || !isAdminRole) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      if (active) {
        loadFichas();
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [configState.isConfigured, isAdminRole, selectedSedeId, loadFichas]);

  useEffect(() => {
    if (!configState.isConfigured || !isAdminRole || !selectedFicha || !selectedDate) {
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      if (active) loadAttendanceData(selectedFicha, selectedDate);
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    configState.isConfigured,
    isAdminRole,
    selectedFicha,
    selectedDate,
    loadAttendanceData,
  ]);

  const handleSelectFicha = (nextFicha) => {
    setSelectedFicha(nextFicha);
    if (!nextFicha) {
      setAprendices([]);
      setAttendanceMap({});
      setExcusasMap({});
      setPorteriaMap({});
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

  const handleUpdateFichaSede = async (nextSedeId) => {
    if (!selectedFicha) return;
    try {
      const savedCentroId = await updateFichaSede(selectedFicha, nextSedeId || null);
      const sedeObj = sedes.find((s) => String(s.id) === String(savedCentroId));
      notify({
        type: 'success',
        title: 'Sede actualizada',
        message: sedeObj
          ? `La ficha ${selectedFicha} quedó asignada a ${sedeObj.nombre}.`
          : `Se quitó la sede de la ficha ${selectedFicha}.`,
      });
      await loadFichas(selectedFicha);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Error al asignar sede',
        message: err.message,
      });
    }
  };

  const handleFichaUpdated = async (nextFichaNumber) => {
    const updatedFichas = (await loadFichas(nextFichaNumber)) || [];
    const exists = updatedFichas.some((f) => f.numero_ficha === nextFichaNumber);
    const targetFicha = exists ? nextFichaNumber : updatedFichas[0]?.numero_ficha || '';
    setSelectedFicha(targetFicha);
    if (targetFicha) {
      await loadAttendanceData(targetFicha, selectedDate);
    } else {
      setAprendices([]);
      setAttendanceMap({});
    }
  };

  const handleFichaDeleted = async () => {
    const remainingFichas = (await loadFichas('')) || [];
    const nextFicha = remainingFichas[0]?.numero_ficha || '';
    setSelectedFicha(nextFicha);
    if (nextFicha) {
      await loadAttendanceData(nextFicha, selectedDate);
    } else {
      setAprendices([]);
      setAttendanceMap({});
    }
  };

  const handleImportCompleted = async ({ ficha, sedeId }) => {
    const targetSede = sedeId ? String(sedeId) : selectedSedeId;
    if (sedeId && selectedSedeId !== 'ALL' && String(selectedSedeId) !== String(sedeId)) {
      setSelectedSedeId(String(sedeId));
    }
    await loadFichas(ficha, targetSede);
    setSelectedFicha(ficha);
    await loadAttendanceData(ficha, selectedDate);
    setActiveTab('asistencia');
  };

  const handleAuthSuccess = (profile) => {
    setIsPasswordRecovery(false);
    setAuthUrlFeedback(null);
    setUserSession({ checked: true, ...profile });
    setAdminPreviewAprendiz(false);
    setShowGuide(false);
    setActiveTab('asistencia');
  };

  const handlePasswordRecoveryCompleted = async () => {
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setIsPasswordRecovery(false);
    await refreshUserSession();
  };

  const handleLogout = async () => {
    await signOutUser();
    if (typeof window !== 'undefined' && (window.location.hash || window.location.search.includes('code='))) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setIsPasswordRecovery(false);
    setAuthUrlFeedback(null);
    setUserSession({
      checked: true,
      isAuthenticated: false,
      email: '',
      rol: '',
      nombre: '',
      documento: '',
    });
    setAdminPreviewAprendiz(false);
    setShowGuide(false);
    setAuthScreenMode('login');
    setFichas([]);
    setAprendices([]);
    setAttendanceMap({});
    setExcusasMap({});
    notify({
      type: 'info',
      title: 'Sesión cerrada',
      message: 'Regresaste a la pantalla de inicio de sesión.',
    });
  };

  const handleConfigUpdated = () => {
    const nextConfig = getSupabaseConfig();
    setConfigState(nextConfig);
    setFichas([]);
    setAprendices([]);
    setAttendanceMap({});
    setExcusasMap({});
    refreshUserSession();
  };

  const effectiveGuideRole = !userSession.isAuthenticated
    ? authScreenMode === 'quick-lookup'
      ? 'aprendiz'
      : 'visitante'
    : !isAdminRole || adminPreviewAprendiz
      ? 'aprendiz'
      : userSession.rol === 'superadmin'
        ? 'superadmin'
        : 'administrador';

  const subtitleText = showGuide
    ? `Guía de uso (${effectiveGuideRole}) · SENA`
    : isPasswordRecovery
      ? 'Restablecimiento de Contraseña · SENA'
      : !userSession.isAuthenticated
      ? authScreenMode === 'quick-lookup'
        ? 'Consulta de Aprendiz (Solo lectura) · SENA'
        : 'Acceso por Roles · SENA'
      : userSession.rol === 'superadmin'
        ? adminPreviewAprendiz
          ? 'Vista Aprendiz (Previsualización) · SENA'
          : 'Superadministrador · SENA'
        : userSession.rol === 'administrador'
          ? adminPreviewAprendiz
            ? 'Vista Aprendiz (Previsualización) · SENA'
            : 'Administrador · SENA'
          : 'Portal Aprendiz (Solo lectura) · SENA';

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
              <p className="truncate text-[11px] font-medium text-slate-500">{subtitleText}</p>
            </div>
          </div>

          {/* Navegación Desktop para Administrador / Superadmin */}
          {showAdminDashboard && (
            <nav aria-label="Navegación principal" className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = !showGuide && activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setShowGuide(false);
                      setActiveTab(item.id);
                    }}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                    <span>{item.label}</span>
                    {item.id === 'excusas' && pendingExcusasCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums ${
                          isActive
                            ? 'bg-white text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {pendingExcusasCount}
                      </span>
                    )}
                    {item.id === 'salidas' && pendingSalidasCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums ${
                          isActive
                            ? 'bg-white text-emerald-800'
                            : 'bg-indigo-100 text-indigo-900'
                        }`}
                      >
                        {pendingSalidasCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Controles de sesión, guía y rol */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              aria-pressed={showGuide}
              aria-label="Manual y guía de uso"
              title="Manual y guía de uso según tu rol"
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                showGuide
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Guía</span>
            </button>

            {userSession.isAuthenticated ? (
              <>
                {isAdminRole && !isPasswordRecovery && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setShowGuide(false);
                        setAdminPreviewAprendiz((prev) => !prev);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      {adminPreviewAprendiz ? (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" strokeWidth={1.75} />
                          <span>Panel Admin</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span className="hidden sm:inline">Vista Aprendiz</span>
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
                  </>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Cerrar sesión"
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

                {authScreenMode === 'quick-lookup' && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowGuide(false);
                      setAuthScreenMode('login');
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                  >
                    <Lock className="h-3.5 w-3.5 text-slate-600" strokeWidth={1.75} />
                    <span>Iniciar Sesión</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {/* Contenido principal */}
      <main
        className={`mx-auto max-w-6xl px-3.5 pt-4 sm:px-6 ${
          showAdminDashboard ? 'pb-28 md:pb-10' : 'pb-10'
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

        {showGuide ? (
          <GuiaUsuarioView
            key={effectiveGuideRole}
            effectiveRole={effectiveGuideRole}
            onBack={() => setShowGuide(false)}
            backLabel="Volver a la pantalla anterior"
          />
        ) : isPasswordRecovery ? (
          <ResetPasswordView
            userEmail={userSession.email}
            onCompleted={handlePasswordRecoveryCompleted}
            onCancel={handleLogout}
            notify={notify}
          />
        ) : !userSession.isAuthenticated ? (
          authScreenMode === 'quick-lookup' ? (
            <AprendizPortalView isSupabaseReady={configState.isConfigured} notify={notify} />
          ) : (
            <AuthLoginView
              key={authUrlFeedback ? 'recovery-error' : 'auth-default'}
              isSupabaseReady={configState.isConfigured}
              initialMode={authUrlFeedback ? 'forgot' : 'login'}
              initialFeedback={authUrlFeedback}
              onClearInitialFeedback={() => setAuthUrlFeedback(null)}
              onOpenConfig={() => setIsConfigOpen(true)}
              onAuthSuccess={handleAuthSuccess}
              onOpenQuickLookup={() => {
                setShowGuide(false);
                setAuthScreenMode('quick-lookup');
              }}
              notify={notify}
            />
          )
        ) : !isAdminRole || adminPreviewAprendiz ? (
          <AprendizPortalView
            isSupabaseReady={configState.isConfigured}
            initialDocumento={userSession.documento}
            userEmail={userSession.email}
            notify={notify}
          />
        ) : (
          <>
            {activeTab === 'asistencia' && (
              <AsistenciaView
                sedes={sedes}
                selectedSedeId={selectedSedeId}
                onSelectSede={setSelectedSedeId}
                onUpdateFichaSede={handleUpdateFichaSede}
                fichas={fichas}
                selectedFicha={selectedFicha}
                onSelectFicha={handleSelectFicha}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                aprendices={aprendices}
                attendanceMap={attendanceMap}
                excusasMap={excusasMap}
                porteriaMap={porteriaMap}
                savingMap={savingMap}
                loadingData={loadingAttendance || loadingFichas}
                onMarkStatus={handleMarkStatus}
                onClearStatus={handleClearStatus}
                onUpdatePrograma={handleUpdatePrograma}
                onFichaUpdated={handleFichaUpdated}
                onFichaDeleted={handleFichaDeleted}
                onOpenExcusas={() => setActiveTab('excusas')}
                onRefresh={() => loadAttendanceData(selectedFicha, selectedDate)}
                onGoToImport={() => setActiveTab('cargar')}
                notify={notify}
              />
            )}

            {activeTab === 'porteria' && (
              <Suspense
                fallback={
                  <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-slate-200 bg-white">
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                  </div>
                }
              >
                <ReportePorteriaView sedes={sedes} notify={notify} />
              </Suspense>
            )}

            {activeTab === 'salidas' && (
              <Suspense
                fallback={
                  <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-slate-200 bg-white">
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                  </div>
                }
              >
                <PermisosSalidaView
                  reviewerEmail={userSession.email}
                  onPermisosChanged={loadPendingExcusasCount}
                  notify={notify}
                />
              </Suspense>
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
                  sedes={sedes}
                  selectedSedeId={selectedSedeId}
                  fichas={fichas}
                  onImportCompleted={handleImportCompleted}
                  notify={notify}
                  isSupabaseReady={configState.isConfigured}
                  onOpenConfig={() => setIsConfigOpen(true)}
                />
              </Suspense>
            )}

            {activeTab === 'sedes' && (
              <SedesManager
                sedes={sedes}
                selectedSedeId={selectedSedeId}
                onSelectSede={setSelectedSedeId}
                onSedesChanged={loadSedes}
                onUseSede={(sedeId) => {
                  setSelectedSedeId(sedeId);
                  setActiveTab('asistencia');
                }}
                loading={loadingSedes}
                onRefresh={loadSedes}
                notify={notify}
              />
            )}

            {activeTab === 'excusas' && (
              <Suspense
                fallback={
                  <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-slate-200 bg-white">
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                  </div>
                }
              >
                <ExcusasView
                  fichas={fichas}
                  selectedFicha={selectedFicha}
                  aprendices={aprendices}
                  reviewerEmail={userSession.email}
                  onExcusasChanged={async () => {
                    await loadPendingExcusasCount();
                    if (selectedFicha && selectedDate) {
                      await loadAttendanceData(selectedFicha, selectedDate);
                    }
                  }}
                  notify={notify}
                />
              </Suspense>
            )}

            {activeTab === 'permisos' && isSuperadmin && (
              <PermisosManager currentEmail={userSession.email} sedes={sedes} notify={notify} />
            )}
          </>
        )}
      </main>

      {/* Barra de navegación inferior para uso con una mano en móviles (Administrador / Superadmin) */}
      {showAdminDashboard && (
        <nav
          aria-label="Navegación móvil"
          className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-2 pt-1.5 backdrop-blur-md md:hidden"
        >
          <div className="mx-auto flex max-w-lg items-center gap-0.5 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = !showGuide && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setShowGuide(false);
                    setActiveTab(item.id);
                  }}
                  className={`relative flex min-h-[48px] min-w-[60px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition sm:text-[11px] ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <div className="relative">
                    <Icon
                      className={`h-5 w-5 ${isActive ? 'text-emerald-700' : ''}`}
                      strokeWidth={isActive ? 2 : 1.75}
                    />
                    {item.id === 'excusas' && pendingExcusasCount > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 flex min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 py-0.5 text-[9px] leading-none font-bold text-white tabular-nums">
                        {pendingExcusasCount > 99 ? '99+' : pendingExcusasCount}
                      </span>
                    )}
                    {item.id === 'salidas' && pendingSalidasCount > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 flex min-w-[16px] items-center justify-center rounded-full bg-indigo-600 px-1 py-0.5 text-[9px] leading-none font-bold text-white tabular-nums">
                        {pendingSalidasCount > 99 ? '99+' : pendingSalidasCount}
                      </span>
                    )}
                  </div>
                  <span className="max-w-full truncate">{item.mobileLabel || item.label}</span>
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
