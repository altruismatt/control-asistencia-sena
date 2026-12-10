import { createClient } from '@supabase/supabase-js';

const STORAGE_URL_KEY = 'sena_asistencia_supabase_url';
const STORAGE_ANON_KEY = 'sena_asistencia_supabase_anon_key';

let cachedClient = null;
let cachedSignature = '';

/**
 * Normaliza la URL de Supabase al origen base (https://tuproyecto.supabase.co),
 * removiendo rutas pegadas por error como /rest/v1 o convirtiendo URLs del dashboard.
 */
export function normalizeSupabaseUrl(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return trimmed;
    }

    // Si alguien pegó la URL del dashboard (https://supabase.com/dashboard/project/<ref>/...)
    if (parsed.hostname === 'supabase.com' || parsed.hostname === 'app.supabase.com') {
      const match = parsed.pathname.match(/\/(?:dashboard\/)?project\/([a-z0-9]{10,})/i);
      if (match && match[1]) {
        return `https://${match[1].toLowerCase()}.supabase.co`;
      }
      return '';
    }

    // Para proyectos Supabase alojados (*.supabase.co / *.supabase.in), la URL base nunca lleva ruta
    if (parsed.hostname.endsWith('.supabase.co') || parsed.hostname.endsWith('.supabase.in')) {
      return parsed.origin;
    }

    // Si alguien pegó /rest/v1 al final de un dominio propio
    const cleanPath = parsed.pathname.replace(/\/rest\/v1.*$/i, '').replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return trimmed;
  }
}

function isPlaceholder(value) {
  const v = String(value ?? '').trim();
  return !v || v.includes('tu-proyecto.supabase.co') || v.includes('tu-anon-key');
}

export function isValidSupabaseUrl(url) {
  try {
    const normalized = normalizeSupabaseUrl(url);
    if (!normalized) return false;
    const parsed = new URL(normalized);
    if (parsed.hostname === 'supabase.com' || parsed.hostname === 'app.supabase.com') {
      return false;
    }
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Obtiene la configuración activa de Supabase priorizando credenciales manuales guardadas en el navegador
 * y usando las variables de entorno VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY como respaldo.
 */
export function getSupabaseConfig() {
  const rawManualUrl =
    typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_URL_KEY) : '';
  const manualUrl = normalizeSupabaseUrl(rawManualUrl);
  const manualKey =
    typeof window !== 'undefined'
      ? String(window.localStorage.getItem(STORAGE_ANON_KEY) ?? '').replace(/\s+/g, '')
      : '';

  const envUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
  const envKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').replace(/\s+/g, '');

  const hasManual = !isPlaceholder(manualUrl) && !isPlaceholder(manualKey);
  const hasEnv = !isPlaceholder(envUrl) && !isPlaceholder(envKey);

  if (hasManual) {
    return {
      url: manualUrl,
      anonKey: manualKey,
      source: 'manual',
      hasEnv,
      isConfigured: isValidSupabaseUrl(manualUrl) && manualKey.length > 10,
    };
  }

  if (hasEnv) {
    return {
      url: envUrl,
      anonKey: envKey,
      source: 'env',
      hasEnv: true,
      isConfigured: isValidSupabaseUrl(envUrl) && envKey.length > 10,
    };
  }

  return {
    url: '',
    anonKey: '',
    source: 'none',
    hasEnv: false,
    isConfigured: false,
  };
}

/**
 * Guarda credenciales manuales de Supabase en localStorage.
 */
export function saveManualSupabaseConfig(url, anonKey) {
  const cleanUrl = normalizeSupabaseUrl(url);
  const cleanKey = String(anonKey ?? '').replace(/\s+/g, '');

  if (!isValidSupabaseUrl(cleanUrl)) {
    throw new Error(
      'La URL de Supabase no es válida. Debe tener la forma https://tuproyecto.supabase.co (Project Settings → Data API).'
    );
  }
  if (cleanKey.length < 15) {
    throw new Error('La clave pública (Anon / Publishable Key) parece incompleta.');
  }

  window.localStorage.setItem(STORAGE_URL_KEY, cleanUrl);
  window.localStorage.setItem(STORAGE_ANON_KEY, cleanKey);
  cachedClient = null;
  cachedSignature = '';
  return { url: cleanUrl, anonKey: cleanKey };
}

/**
 * Elimina credenciales manuales para volver a usar las variables de entorno (.env).
 */
export function clearManualSupabaseConfig() {
  window.localStorage.removeItem(STORAGE_URL_KEY);
  window.localStorage.removeItem(STORAGE_ANON_KEY);
  cachedClient = null;
  cachedSignature = '';
}

/**
 * Devuelve una instancia reutilizable del cliente de Supabase o null si no hay credenciales válidas.
 */
export function getSupabaseClient() {
  const config = getSupabaseConfig();
  if (!config.isConfigured) return null;

  const signature = `${config.url}::${config.anonKey}`;
  if (!cachedClient || cachedSignature !== signature) {
    cachedClient = createClient(config.url, config.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    cachedSignature = signature;
  }

  return cachedClient;
}

/**
 * Verifica conectividad, existencia de tablas y función RPC de consulta segura en Supabase.
 */
export async function testSupabaseConnection(overrideUrl, overrideKey) {
  const rawInput = overrideUrl !== undefined ? overrideUrl : getSupabaseConfig().url;
  const url = normalizeSupabaseUrl(rawInput);
  const anonKey = String(
    overrideKey !== undefined ? overrideKey : getSupabaseConfig().anonKey
  ).replace(/\s+/g, '');

  if (!isValidSupabaseUrl(url) || !anonKey) {
    throw new Error(
      'Ingresa una URL válida (ej. https://tuproyecto.supabase.co) y tu clave pública antes de probar.'
    );
  }

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const tables = ['centros_formacion', 'aprendices', 'asistencias', 'administradores'];
  const status = {};

  for (const table of tables) {
    const { error } = await client.from(table).select('id').limit(1);
    // Para administradores la PK es email (no id), así que si falla por columna id no cuenta como tabla faltante
    if (error && table === 'administradores' && error.code === '42703') {
      const { error: emailErr } = await client.from(table).select('email').limit(1);
      status[table] = emailErr
        ? { ok: false, message: emailErr.message || emailErr.code }
        : { ok: true };
      continue;
    }
    if (error) {
      status[table] = { ok: false, message: error.message || error.code || 'Error desconocido' };
    } else {
      status[table] = { ok: true };
    }
  }

  const { error: rpcError } = await client.rpc('consultar_asistencia_aprendiz', {
    p_documento: '000000',
  });
  if (rpcError) {
    status.consultar_asistencia_aprendiz = {
      ok: false,
      message: rpcError.message || rpcError.code || 'Falta función RPC',
    };
  } else {
    status.consultar_asistencia_aprendiz = { ok: true };
  }

  const missing = Object.entries(status)
    .filter(([, value]) => !value.ok)
    .map(([item, value]) => `${item}: ${value.message}`);

  if (missing.length > 0) {
    throw new Error(
      `Falta actualizar la base de datos (${missing.join(' | ')}). Ejecuta el Script SQL de Migración actualizado en Supabase.`
    );
  }

  return { ok: true, normalizedUrl: url, tables: status };
}
