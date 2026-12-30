import { getSupabaseClient } from '../lib/supabaseClient.js';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    const err = new Error('Supabase no está configurado. Configura tus credenciales para continuar.');
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }
  return client;
}

function mapSupabaseError(error, fallbackMessage) {
  if (!error) return new Error(fallbackMessage);
  if (error.code === '23505') {
    if (String(error.message).includes('documento')) {
      return new Error('Ya existe un aprendiz con ese número de documento.');
    }
    return new Error('Registro duplicado en la base de datos.');
  }
  if (error.code === '23503') {
    return new Error('No se puede eliminar porque tiene registros asociados.');
  }
  if (
    error.code === '42P01' ||
    error.code === '42703' ||
    String(error.message).includes('does not exist')
  ) {
    return new Error(
      'Tu base de datos en Supabase necesita actualizarse. Abre Configuración y ejecuta el Script SQL de Migración.'
    );
  }
  return new Error(error.message || fallbackMessage);
}

async function resolveFallbackCentroId(supabase) {
  const { data: existing } = await supabase
    .from('centros_formacion')
    .select('id')
    .order('id', { ascending: true })
    .limit(1);

  if (existing && existing.length > 0) {
    return existing[0].id;
  }

  const { data: created, error } = await supabase
    .from('centros_formacion')
    .insert({ nombre: 'General' })
    .select('id')
    .single();

  if (error || !created) return null;
  return created.id;
}

/**
 * Lista todas las Sedes registradas (tabla centros_formacion).
 */
export async function fetchSedes() {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('centros_formacion')
    .select('id, nombre, creado_en')
    .order('nombre', { ascending: true });

  if (error) throw mapSupabaseError(error, 'Error al cargar las sedes.');
  return data ?? [];
}

/**
 * Crea una nueva Sede.
 */
export async function createSede(nombre) {
  const supabase = requireClient();
  const clean = String(nombre ?? '').trim();
  if (clean.length < 2) {
    throw new Error('Escribe un nombre válido para la sede.');
  }

  const { data, error } = await supabase
    .from('centros_formacion')
    .insert({ nombre: clean })
    .select('id, nombre, creado_en')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Ya existe una sede con ese nombre.');
    }
    throw mapSupabaseError(error, 'No se pudo crear la sede.');
  }
  return data;
}

/**
 * Renombra una Sede existente.
 */
export async function updateSede(id, nombre) {
  const supabase = requireClient();
  const clean = String(nombre ?? '').trim();
  if (clean.length < 2) {
    throw new Error('Escribe un nombre válido para la sede.');
  }

  const { data, error } = await supabase
    .from('centros_formacion')
    .update({ nombre: clean })
    .eq('id', id)
    .select('id, nombre, creado_en')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Ya existe otra sede con ese nombre.');
    }
    throw mapSupabaseError(error, 'No se pudo actualizar la sede.');
  }
  return data;
}

/**
 * Elimina una Sede (solo si no tiene aprendices asociados).
 */
export async function deleteSede(id) {
  const supabase = requireClient();
  const { error } = await supabase.from('centros_formacion').delete().eq('id', id);
  if (error) {
    if (error.code === '23503') {
      throw new Error('No se puede eliminar esta sede porque tiene fichas/aprendices asociados.');
    }
    throw mapSupabaseError(error, 'No se pudo eliminar la sede.');
  }
}

/**
 * Obtiene todas las fichas únicas registradas con su sede, programa formativo y total de aprendices.
 * Si se pasa sedeId (distinto de 'ALL'/vacío), filtra únicamente las fichas de esa sede.
 */
export async function fetchFichas(sedeId = null) {
  const supabase = requireClient();

  const pageSize = 1000;
  let from = 0;
  const fichaMap = new Map();
  const filterBySede = sedeId !== null && sedeId !== '' && String(sedeId) !== 'ALL';

  while (true) {
    let query = supabase
      .from('aprendices')
      .select('numero_ficha, programa_formativo, centro_id')
      .range(from, from + pageSize - 1);

    if (filterBySede) {
      query = query.eq('centro_id', Number(sedeId));
    }

    const { data, error } = await query;
    if (error) throw mapSupabaseError(error, 'Error al consultar las fichas.');

    const rows = data ?? [];
    for (const row of rows) {
      const ficha = String(row.numero_ficha ?? '').trim();
      if (!ficha) continue;
      const programa = String(row.programa_formativo ?? '').trim();
      const centroId = row.centro_id ?? null;
      const existing = fichaMap.get(ficha);
      if (existing) {
        existing.total_aprendices += 1;
        if (!existing.programa_formativo && programa) {
          existing.programa_formativo = programa;
        }
        if (!existing.centro_id && centroId) {
          existing.centro_id = centroId;
        }
      } else {
        fichaMap.set(ficha, {
          numero_ficha: ficha,
          programa_formativo: programa,
          centro_id: centroId,
          total_aprendices: 1,
        });
      }
    }

    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return Array.from(fichaMap.values()).sort((a, b) =>
    a.numero_ficha.localeCompare(b.numero_ficha, 'es', { numeric: true })
  );
}

/**
 * Lista todos los aprendices de una Ficha específica.
 */
export async function fetchAprendicesByFicha(numeroFicha) {
  if (!numeroFicha) return [];
  const supabase = requireClient();

  const { data, error } = await supabase
    .from('aprendices')
    .select('id, numero_ficha, programa_formativo, documento, nombre, creado_en')
    .eq('numero_ficha', String(numeroFicha).trim())
    .order('nombre', { ascending: true });

  if (error) throw mapSupabaseError(error, 'Error al cargar los aprendices de la ficha.');
  return data ?? [];
}

/**
 * Guarda o actualiza masivamente aprendices en Supabase usando upsert por documento.
 */
export async function upsertAprendices(
  numeroFicha,
  aprendices,
  programaFormativo = '',
  centroId = null
) {
  const supabase = requireClient();
  const cleanFicha = String(numeroFicha ?? '').trim();
  const cleanPrograma = String(programaFormativo ?? '').trim();
  const numericCentroId = centroId ? Number(centroId) : null;

  if (!cleanFicha) throw new Error('Ingresa el número de Ficha.');

  const uniqueMap = new Map();
  for (const item of aprendices) {
    const doc = String(item.documento ?? '').trim();
    const nombre = String(item.nombre ?? '').trim();
    if (!doc || !nombre) continue;
    const record = {
      numero_ficha: cleanFicha,
      documento: doc,
      nombre,
    };
    if (cleanPrograma) {
      record.programa_formativo = cleanPrograma;
    }
    if (numericCentroId) {
      record.centro_id = numericCentroId;
    }
    uniqueMap.set(doc, record);
  }

  const payload = Array.from(uniqueMap.values());
  if (payload.length === 0) {
    throw new Error('No hay aprendices válidos para guardar.');
  }

  const chunkSize = 200;
  const saved = [];
  let fallbackCentroId = null;

  for (let i = 0; i < payload.length; i += chunkSize) {
    const batch = payload.slice(i, i + chunkSize).map((item) =>
      fallbackCentroId ? { ...item, centro_id: fallbackCentroId } : item
    );

    let { data, error } = await supabase
      .from('aprendices')
      .upsert(batch, { onConflict: 'documento' })
      .select('id, numero_ficha, programa_formativo, documento, nombre, creado_en');

    if (error?.code === '23502' && String(error.message).includes('centro_id') && !fallbackCentroId) {
      fallbackCentroId = await resolveFallbackCentroId(supabase);
      if (fallbackCentroId) {
        const retryBatch = batch.map((item) => ({ ...item, centro_id: fallbackCentroId }));
        const retryRes = await supabase
          .from('aprendices')
          .upsert(retryBatch, { onConflict: 'documento' })
          .select('id, numero_ficha, programa_formativo, documento, nombre, creado_en');
        data = retryRes.data;
        error = retryRes.error;
      }
    }

    if (error) throw mapSupabaseError(error, 'Error al guardar la lista de aprendices.');
    if (data) saved.push(...data);
  }

  return saved;
}

/**
 * Actualiza el nombre del Programa Formativo y/o el número de Ficha para todos sus aprendices.
 */
export async function updateFichaInfo(currentFicha, { numeroFicha, programaFormativo }) {
  const supabase = requireClient();
  const oldFicha = String(currentFicha ?? '').trim();
  const nextFicha = String(numeroFicha ?? oldFicha).trim();
  const cleanPrograma = String(programaFormativo ?? '').trim();

  if (!oldFicha || !nextFicha) {
    throw new Error('Selecciona un número de Ficha válido.');
  }

  const { error } = await supabase
    .from('aprendices')
    .update({
      numero_ficha: nextFicha,
      programa_formativo: cleanPrograma || null,
    })
    .eq('numero_ficha', oldFicha);

  if (error) throw mapSupabaseError(error, 'Error al actualizar los datos de la ficha.');
  return { numeroFicha: nextFicha, programaFormativo: cleanPrograma };
}

/**
 * Actualiza los datos de un aprendiz específico (documento y nombre).
 */
export async function updateAprendiz(aprendizId, { documento, nombre }) {
  const supabase = requireClient();
  const cleanDoc = String(documento ?? '').trim();
  const cleanNombre = String(nombre ?? '').trim();

  if (!/^\d{6,12}$/.test(cleanDoc)) {
    throw new Error('El documento debe tener entre 6 y 12 dígitos.');
  }
  if (cleanNombre.length < 3) {
    throw new Error('Escribe el nombre completo del aprendiz.');
  }

  const { data, error } = await supabase
    .from('aprendices')
    .update({ documento: cleanDoc, nombre: cleanNombre })
    .eq('id', aprendizId)
    .select('id, numero_ficha, programa_formativo, documento, nombre, creado_en')
    .single();

  if (error) throw mapSupabaseError(error, 'Error al actualizar el aprendiz.');
  return data;
}

/**
 * Actualiza el nombre del Programa Formativo para todos los aprendices de una Ficha.
 */
export async function updateFichaPrograma(numeroFicha, programaFormativo) {
  const result = await updateFichaInfo(numeroFicha, {
    numeroFicha,
    programaFormativo,
  });
  return result.programaFormativo;
}

/**
 * Asigna o cambia la Sede (centro_id) para todos los aprendices de una Ficha.
 */
export async function updateFichaSede(numeroFicha, centroId) {
  const supabase = requireClient();
  const cleanFicha = String(numeroFicha ?? '').trim();
  if (!cleanFicha) throw new Error('Selecciona una Ficha válida.');

  const numericCentroId = centroId ? Number(centroId) : null;
  const { error } = await supabase
    .from('aprendices')
    .update({ centro_id: numericCentroId })
    .eq('numero_ficha', cleanFicha);

  if (error) throw mapSupabaseError(error, 'No se pudo actualizar la sede de la ficha.');
  return numericCentroId;
}

/**
 * Elimina un aprendiz de la base de datos (limpiando primero sus asistencias).
 */
export async function deleteAprendiz(aprendizId) {
  const supabase = requireClient();
  const { error: attError } = await supabase
    .from('asistencias')
    .delete()
    .eq('aprendiz_id', aprendizId);
  if (attError) throw mapSupabaseError(attError, 'Error al eliminar las asistencias del aprendiz.');

  const { error } = await supabase.from('aprendices').delete().eq('id', aprendizId);
  if (error) throw mapSupabaseError(error, 'Error al eliminar el aprendiz.');
}

/**
 * Elimina por completo una ficha (todos sus aprendices y sus asistencias).
 */
export async function deleteFicha(numeroFicha) {
  const supabase = requireClient();
  const cleanFicha = String(numeroFicha ?? '').trim();

  if (!cleanFicha) {
    throw new Error('Selecciona una Ficha válida.');
  }

  const { data: students, error: fetchError } = await supabase
    .from('aprendices')
    .select('id')
    .eq('numero_ficha', cleanFicha);

  if (fetchError) throw mapSupabaseError(fetchError, 'Error al consultar la ficha a eliminar.');

  const ids = (students ?? []).map((s) => s.id);
  const chunkSize = 200;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const batch = ids.slice(i, i + chunkSize);
    const { error: attError } = await supabase
      .from('asistencias')
      .delete()
      .in('aprendiz_id', batch);
    if (attError) {
      throw mapSupabaseError(attError, 'Error al eliminar las asistencias de la ficha.');
    }
  }

  const { error: deleteError } = await supabase
    .from('aprendices')
    .delete()
    .eq('numero_ficha', cleanFicha);

  if (deleteError) throw mapSupabaseError(deleteError, 'Error al eliminar la ficha.');
  return { deletedCount: ids.length };
}

/**
 * Obtiene las asistencias de una lista de aprendices para una fecha (YYYY-MM-DD).
 */
export async function fetchAsistenciasByFecha(aprendizIds, fecha) {
  if (!aprendizIds || aprendizIds.length === 0 || !fecha) return [];
  const supabase = requireClient();

  const chunkSize = 200;
  const results = [];

  for (let i = 0; i < aprendizIds.length; i += chunkSize) {
    const idsBatch = aprendizIds.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from('asistencias')
      .select('id, aprendiz_id, fecha, estado, hora_registro')
      .in('aprendiz_id', idsBatch)
      .eq('fecha', fecha);

    if (error) throw mapSupabaseError(error, 'Error al cargar el registro de asistencias.');
    if (data) results.push(...data);
  }

  return results;
}

/**
 * Registra o actualiza la asistencia de un aprendiz en un día específico (upsert por aprendiz_id y fecha).
 */
export async function upsertAsistencia({ aprendizId, fecha, estado, horaRegistro }) {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('asistencias')
    .upsert(
      {
        aprendiz_id: aprendizId,
        fecha,
        estado,
        hora_registro: horaRegistro,
      },
      { onConflict: 'aprendiz_id,fecha' }
    )
    .select('id, aprendiz_id, fecha, estado, hora_registro')
    .single();

  if (error) throw mapSupabaseError(error, 'Error al guardar la asistencia.');
  return data;
}

/**
 * Elimina la marca de asistencia de un aprendiz en una fecha (vuelve a estado Pendiente).
 */
export async function deleteAsistencia(aprendizId, fecha) {
  const supabase = requireClient();
  const { error } = await supabase
    .from('asistencias')
    .delete()
    .eq('aprendiz_id', aprendizId)
    .eq('fecha', fecha);

  if (error) throw mapSupabaseError(error, 'Error al limpiar la marca de asistencia.');
}

/**
 * Obtiene el perfil y rol ('superadmin', 'administrador' o 'aprendiz') de la sesión actual.
 */
export async function getCurrentUserSession() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { isAuthenticated: false, email: '', rol: '', nombre: '', documento: '' };
  }

  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError || !session?.user) {
    return { isAuthenticated: false, email: '', rol: '', nombre: '', documento: '' };
  }

  const metadata = session.user.user_metadata || {};
  const { data: profile, error: rpcError } = await supabase.rpc('registrar_perfil_usuario', {
    p_nombre: metadata.nombre || null,
    p_documento: metadata.documento || null,
  });

  if (rpcError) {
    if (rpcError.code === 'PGRST202' || rpcError.code === '42883' || rpcError.code === '42P01') {
      throw new Error(
        'Falta ejecutar el Script SQL de Migración actualizado en Supabase para habilitar los roles.'
      );
    }
    throw mapSupabaseError(rpcError, 'No se pudo obtener el rol del usuario.');
  }

  return {
    isAuthenticated: true,
    email: profile?.email || session.user.email || '',
    rol: profile?.rol || 'aprendiz',
    nombre: profile?.nombre || '',
    documento: profile?.documento || '',
  };
}

/**
 * Inicia sesión con correo y contraseña y devuelve el perfil con su rol asignado.
 */
export async function signInUser(email, password) {
  const supabase = requireClient();
  const cleanEmail = String(email ?? '').trim().toLowerCase();

  if (!cleanEmail || !password) {
    throw new Error('Ingresa tu correo y contraseña.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error) {
    if (String(error.message).toLowerCase().includes('invalid login credentials')) {
      throw new Error('Correo o contraseña incorrectos.');
    }
    if (String(error.message).toLowerCase().includes('email not confirmed')) {
      throw new Error('Tu correo aún no está confirmado. Revisa tu bandeja o confirma el usuario en Supabase.');
    }
    throw new Error(error.message || 'No se pudo iniciar sesión.');
  }

  const metadata = data.user?.user_metadata || {};
  const { data: profile, error: rpcError } = await supabase.rpc('registrar_perfil_usuario', {
    p_nombre: metadata.nombre || null,
    p_documento: metadata.documento || null,
  });

  if (rpcError) {
    if (rpcError.code === 'PGRST202' || rpcError.code === '42883' || rpcError.code === '42P01') {
      throw new Error(
        'Falta ejecutar el Script SQL de Migración actualizado en Supabase para habilitar los roles.'
      );
    }
    throw mapSupabaseError(rpcError, 'No se pudo verificar el rol del usuario.');
  }

  return {
    isAuthenticated: true,
    email: profile?.email || data.user?.email || cleanEmail,
    rol: profile?.rol || 'aprendiz',
    nombre: profile?.nombre || '',
    documento: profile?.documento || '',
  };
}

/**
 * Registra una nueva cuenta en Supabase Auth (por defecto con rol 'aprendiz';
 * si el Superadmin ya pre-autorizó ese correo como admin/superadmin, conserva ese rol).
 */
export async function signUpUser({ email, password, nombre = '', documento = '' }) {
  const supabase = requireClient();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const cleanNombre = String(nombre ?? '').trim();
  const cleanDoc = String(documento ?? '').replace(/\D/g, '');

  if (!cleanEmail || !password || password.length < 6) {
    throw new Error('Ingresa un correo válido y una contraseña de al menos 6 caracteres.');
  }

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        nombre: cleanNombre || null,
        documento: cleanDoc || null,
      },
    },
  });

  if (error) {
    throw new Error(error.message || 'No se pudo crear la cuenta.');
  }

  if (!data.session) {
    return {
      needsEmailConfirmation: true,
      email: cleanEmail,
    };
  }

  const { data: profile, error: rpcError } = await supabase.rpc('registrar_perfil_usuario', {
    p_nombre: cleanNombre || null,
    p_documento: cleanDoc || null,
  });

  if (rpcError) {
    throw mapSupabaseError(rpcError, 'Cuenta creada, pero falta actualizar el Script SQL en Supabase.');
  }

  return {
    needsEmailConfirmation: false,
    profile: {
      isAuthenticated: true,
      email: profile?.email || cleanEmail,
      rol: profile?.rol || 'aprendiz',
      nombre: profile?.nombre || cleanNombre,
      documento: profile?.documento || cleanDoc,
    },
  };
}

/**
 * Cierra la sesión actual.
 */
export async function signOutUser() {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.auth.signOut();
}

/**
 * Envía un correo de recuperación de contraseña mediante Supabase Auth.
 */
export async function requestPasswordReset(email) {
  const supabase = requireClient();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
    throw new Error('Ingresa un correo electrónico válido para recuperar tu contraseña.');
  }

  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(
    cleanEmail,
    redirectTo ? { redirectTo } : undefined
  );

  if (error) {
    const msg = String(error.message || '').toLowerCase();
    if (msg.includes('rate limit') || error.status === 429 || error.code === 'over_email_send_rate_limit') {
      throw new Error(
        'Por seguridad, espera unos segundos antes de solicitar otro correo de recuperación.'
      );
    }
    if (msg.includes('redirect')) {
      throw new Error(
        'Falta autorizar esta URL en Supabase (Authentication → URL Configuration → Redirect URLs).'
      );
    }
    throw new Error(error.message || 'No se pudo enviar el correo de recuperación.');
  }

  return { email: cleanEmail };
}

/**
 * Actualiza la contraseña del usuario autenticado (usado al volver desde el enlace de recuperación).
 */
export async function updateUserPassword(newPassword) {
  const supabase = requireClient();
  const cleanPassword = String(newPassword ?? '');
  if (cleanPassword.length < 6) {
    throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
  }

  const { error } = await supabase.auth.updateUser({
    password: cleanPassword,
  });

  if (error) {
    const msg = String(error.message || '').toLowerCase();
    if (msg.includes('same_password') || msg.includes('different from the old password')) {
      throw new Error('La nueva contraseña debe ser diferente a la contraseña anterior.');
    }
    if (msg.includes('session missing') || msg.includes('jwt') || error.status === 401) {
      throw new Error(
        'Tu enlace de recuperación expiró. Vuelve a solicitar un enlace desde la pantalla de inicio.'
      );
    }
    throw new Error(error.message || 'No se pudo actualizar la contraseña.');
  }

  return { ok: true };
}

/**
 * Lista todos los usuarios y roles registrados (exclusivo para rol 'superadmin').
 */
export async function fetchPerfilesUsuarios() {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('perfiles_usuarios')
    .select('email, rol, nombre, documento, creado_en, actualizado_en')
    .order('creado_en', { ascending: false });

  if (error) throw mapSupabaseError(error, 'Error al cargar la lista de permisos.');
  return data ?? [];
}

/**
 * Crea o actualiza el rol y datos de un usuario por correo (exclusivo para 'superadmin').
 */
export async function upsertPerfilUsuario({ email, rol, nombre = '', documento = '' }) {
  const supabase = requireClient();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const validRoles = new Set(['superadmin', 'administrador', 'aprendiz']);

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  if (!validRoles.has(rol)) {
    throw new Error('Selecciona un rol válido.');
  }

  const cleanDoc = String(documento ?? '').replace(/\D/g, '');
  const payload = {
    email: cleanEmail,
    rol,
    nombre: String(nombre ?? '').trim() || null,
    documento: cleanDoc || null,
    actualizado_en: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('perfiles_usuarios')
    .upsert(payload, { onConflict: 'email' })
    .select('email, rol, nombre, documento, creado_en, actualizado_en')
    .single();

  if (error) throw mapSupabaseError(error, 'Error al guardar el permiso del usuario.');
  return data;
}

/**
 * Cambia el rol de un usuario existente (exclusivo para 'superadmin').
 */
export async function updatePerfilRol(email, rol) {
  const supabase = requireClient();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const { data, error } = await supabase
    .from('perfiles_usuarios')
    .update({ rol, actualizado_en: new Date().toISOString() })
    .eq('email', cleanEmail)
    .select('email, rol, nombre, documento, creado_en, actualizado_en')
    .single();

  if (error) throw mapSupabaseError(error, 'Error al actualizar el rol.');
  return data;
}

/**
 * Elimina el registro de permiso de un usuario (exclusivo para 'superadmin').
 */
export async function deletePerfilUsuario(email) {
  const supabase = requireClient();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const { error } = await supabase.from('perfiles_usuarios').delete().eq('email', cleanEmail);
  if (error) throw mapSupabaseError(error, 'Error al eliminar el permiso del usuario.');
}

/**
 * Consulta pública de SOLO LECTURA para un aprendiz por su documento exacto y fecha.
 * Invoca la función RPC consultar_asistencia_aprendiz en Supabase (no permite modificaciones).
 */
export async function consultarAsistenciaAprendiz(documento, fecha) {
  const supabase = requireClient();
  const cleanDoc = String(documento ?? '').replace(/\D/g, '');

  if (!/^\d{6,12}$/.test(cleanDoc)) {
    throw new Error('Ingresa un número de documento válido (entre 6 y 12 dígitos).');
  }

  const { data, error } = await supabase.rpc('consultar_asistencia_aprendiz', {
    p_documento: cleanDoc,
    p_fecha: fecha || null,
  });

  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') {
      throw new Error(
        'Falta actualizar el Script SQL en Supabase para habilitar la consulta de aprendiz.'
      );
    }
    throw new Error(error.message || 'No se pudo consultar la asistencia.');
  }

  return data;
}

const EXCUSES_BUCKET = 'excusas-medicas';
const MAX_EXCUSA_FILE_BYTES = 5 * 1024 * 1024;
const EXT_TO_MIME = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};
const MIME_TO_EXT = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function isMissingSchemaObjectError(error) {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === '42883' ||
    error.code === 'PGRST202' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function')
  );
}

/**
 * Valida tamaño y formato del soporte médico (PDF o imagen hasta 5 MB).
 */
export function validateExcusaFile(file) {
  if (!file) {
    throw new Error('Selecciona un archivo PDF o imagen de soporte.');
  }
  if (file.size > MAX_EXCUSA_FILE_BYTES) {
    throw new Error('El soporte médico supera el límite de 5 MB.');
  }

  const rawName = String(file.name || '').trim();
  const extFromName = rawName.includes('.') ? rawName.split('.').pop().toLowerCase() : '';
  const mimeFromFile = String(file.type || '').toLowerCase();

  let ext = EXT_TO_MIME[extFromName] ? extFromName : MIME_TO_EXT[mimeFromFile] || '';
  const mime = MIME_TO_EXT[mimeFromFile] ? mimeFromFile : EXT_TO_MIME[ext] || '';

  if (!ext || !mime) {
    throw new Error('Formato no compatible. Sube un archivo PDF, JPG, PNG o WEBP.');
  }

  return { ext, mime };
}

/**
 * Sube un soporte médico al bucket privado de Supabase Storage usando upsert: false.
 */
export async function uploadExcusaArchivo(documento, file) {
  const supabase = requireClient();
  const cleanDoc = String(documento ?? '').replace(/\D/g, '');
  if (cleanDoc.length < 6 || cleanDoc.length > 12) {
    throw new Error('Número de documento inválido para asociar el soporte.');
  }

  const { ext, mime } = validateExcusaFile(file);
  const randomSuffix = Math.random().toString(36).slice(2, 10);
  const uniqueName = `${Date.now()}-${randomSuffix}.${ext}`;
  const archivoPath = `${cleanDoc}/${uniqueName}`;

  const { error } = await supabase.storage.from(EXCUSES_BUCKET).upload(archivoPath, file, {
    upsert: false,
    contentType: mime,
  });

  if (error) {
    const msg = String(error.message || '').toLowerCase();
    if (msg.includes('bucket') || msg.includes('not found')) {
      throw new Error(
        'Falta crear el depósito privado de excusas en Supabase. Ejecuta el Script SQL de Migración actualizado.'
      );
    }
    throw mapSupabaseError(error, 'No se pudo subir el soporte médico.');
  }

  return {
    archivoPath,
    archivoNombre: String(file.name || uniqueName).slice(0, 180),
    archivoMime: mime,
    archivoSize: file.size,
  };
}

/**
 * Radica una excusa médica desde el Portal Aprendiz mediante RPC SECURITY DEFINER.
 */
export async function registrarExcusaAprendiz({ documento, fecha, motivo, file = null }) {
  const supabase = requireClient();
  const cleanDoc = String(documento ?? '').replace(/\D/g, '');
  if (cleanDoc.length < 6 || cleanDoc.length > 12) {
    throw new Error('Ingresa un número de documento válido de 6 a 12 dígitos.');
  }
  if (!fecha) {
    throw new Error('Selecciona la fecha de la inasistencia o novedad.');
  }
  const cleanMotivo = String(motivo ?? '').trim();
  if (cleanMotivo.length < 5) {
    throw new Error('Escribe la causa o motivo de la excusa (mínimo 5 caracteres).');
  }
  if (cleanMotivo.length > 1500) {
    throw new Error('La descripción de la excusa no puede superar 1500 caracteres.');
  }

  let uploaded = null;
  if (file) {
    uploaded = await uploadExcusaArchivo(cleanDoc, file);
  }

  const { data, error } = await supabase.rpc('registrar_excusa_aprendiz', {
    p_documento: cleanDoc,
    p_fecha: fecha,
    p_motivo: cleanMotivo,
    p_archivo_path: uploaded?.archivoPath ?? null,
    p_archivo_nombre: uploaded?.archivoNombre ?? null,
    p_archivo_mime: uploaded?.archivoMime ?? null,
    p_archivo_size: uploaded?.archivoSize ?? null,
  });

  if (error) {
    if (isMissingSchemaObjectError(error)) {
      throw new Error(
        'Falta actualizar el Script SQL en Supabase para habilitar el módulo de excusas médicas.'
      );
    }
    throw new Error(error.message || 'No se pudo radicar la excusa médica.');
  }

  if (!data?.ok) {
    throw new Error(data?.mensaje || 'No se pudo radicar la excusa médica.');
  }

  return data;
}

/**
 * Permite a un administrador o instructor registrar una excusa médica manualmente.
 */
export async function createExcusaAdmin({
  aprendizId,
  documento,
  fecha,
  motivo,
  file = null,
  estado = 'Pendiente',
  observacion = '',
  revisadoPor = '',
}) {
  const supabase = requireClient();
  if (!aprendizId) throw new Error('Selecciona un aprendiz válido.');
  if (!fecha) throw new Error('Selecciona la fecha de la excusa.');

  const cleanMotivo = String(motivo ?? '').trim();
  if (cleanMotivo.length < 5) {
    throw new Error('Escribe la causa o motivo de la excusa (mínimo 5 caracteres).');
  }

  let uploaded = null;
  if (file) {
    uploaded = await uploadExcusaArchivo(documento, file);
  }

  const normalizedEstado = ['Pendiente', 'Aprobada', 'Denegada'].includes(estado)
    ? estado
    : 'Pendiente';
  const cleanObs = String(observacion ?? '').trim();

  const payload = {
    aprendiz_id: aprendizId,
    fecha,
    motivo: cleanMotivo,
    estado: normalizedEstado,
    archivo_path: uploaded?.archivoPath ?? null,
    archivo_nombre: uploaded?.archivoNombre ?? null,
    archivo_mime: uploaded?.archivoMime ?? null,
    archivo_size: uploaded?.archivoSize ?? null,
    observacion_admin: cleanObs || null,
    revisado_por: normalizedEstado === 'Pendiente' ? null : String(revisadoPor ?? '').trim() || null,
    revisado_en: normalizedEstado === 'Pendiente' ? null : new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('excusas')
    .insert(payload)
    .select(
      'id, aprendiz_id, fecha, motivo, estado, archivo_path, archivo_nombre, archivo_mime, archivo_size, observacion_admin, revisado_por, revisado_en, creado_en'
    )
    .single();

  if (error) throw mapSupabaseError(error, 'No se pudo registrar la excusa médica.');
  return data;
}

/**
 * Lista las excusas médicas con filtros para el panel Administrador / Superadmin.
 */
export async function fetchExcusasAdmin({ numeroFicha, fecha, estado } = {}) {
  const supabase = requireClient();
  let query = supabase
    .from('excusas')
    .select(
      'id, aprendiz_id, fecha, motivo, estado, archivo_path, archivo_nombre, archivo_mime, archivo_size, observacion_admin, revisado_por, revisado_en, creado_en, aprendices!inner(id, numero_ficha, programa_formativo, documento, nombre)'
    )
    .order('creado_en', { ascending: false })
    .limit(200);

  if (numeroFicha) {
    query = query.eq('aprendices.numero_ficha', String(numeroFicha));
  }
  if (fecha) {
    query = query.eq('fecha', fecha);
  }
  if (estado && estado !== 'Todas') {
    query = query.eq('estado', estado);
  }

  const { data, error } = await query;
  if (error) throw mapSupabaseError(error, 'Error al cargar las excusas médicas.');

  return (data ?? []).map((row) => ({
    ...row,
    aprendiz: row.aprendices
      ? {
          id: row.aprendices.id,
          numero_ficha: row.aprendices.numero_ficha,
          programa_formativo: row.aprendices.programa_formativo || '',
          documento: row.aprendices.documento,
          nombre: row.aprendices.nombre,
        }
      : null,
  }));
}

/**
 * Obtiene la cantidad de excusas médicas pendientes de revisión.
 */
export async function fetchPendingExcusasCount() {
  const client = getSupabaseClient();
  if (!client) return 0;

  const { count, error } = await client
    .from('excusas')
    .select('id', { count: 'exact', head: true })
    .eq('estado', 'Pendiente');

  if (error) {
    if (isMissingSchemaObjectError(error)) return 0;
    return 0;
  }
  return count ?? 0;
}

/**
 * Obtiene la excusa más reciente por aprendiz para una fecha específica (para AsistenciaView y Excel).
 */
export async function fetchExcusasByAprendicesAndFecha(aprendizIds, fecha) {
  const supabase = requireClient();
  if (!aprendizIds?.length || !fecha) return {};

  const { data, error } = await supabase
    .from('excusas')
    .select('id, aprendiz_id, fecha, motivo, estado, observacion_admin, archivo_path, archivo_nombre, creado_en')
    .in('aprendiz_id', aprendizIds)
    .eq('fecha', fecha)
    .order('creado_en', { ascending: false });

  if (error) {
    if (isMissingSchemaObjectError(error)) return {};
    throw mapSupabaseError(error, 'Error al cargar el estado de excusas del día.');
  }

  const map = {};
  for (const row of data ?? []) {
    if (!map[row.aprendiz_id]) {
      map[row.aprendiz_id] = row;
    }
  }
  return map;
}

/**
 * Genera una URL temporal firmada (5 min) para que solo administradores vean el soporte privado.
 */
export async function getExcusaSignedUrl(archivoPath, expiresInSeconds = 300) {
  const supabase = requireClient();
  if (!archivoPath) throw new Error('Esta excusa no tiene archivo soporte adjunto.');

  const { data, error } = await supabase.storage
    .from(EXCUSES_BUCKET)
    .createSignedUrl(archivoPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw mapSupabaseError(error, 'No se pudo generar el enlace seguro del soporte médico.');
  }
  return data.signedUrl;
}

/**
 * Aprueba, deniega o devuelve a pendiente una excusa médica (y opcionalmente marca Asistió).
 */
export async function revisarExcusa({
  excusaId,
  estado,
  observacion = '',
  revisadoPor = '',
  marcarAsistio = false,
  aprendizId,
  fecha,
}) {
  const supabase = requireClient();
  if (!excusaId) throw new Error('Excusa no válida.');
  if (!['Aprobada', 'Denegada', 'Pendiente'].includes(estado)) {
    throw new Error('Estado de revisión inválido.');
  }

  const cleanObs = String(observacion ?? '').trim();
  const updatePayload = {
    estado,
    observacion_admin: cleanObs || null,
    revisado_por: estado === 'Pendiente' ? null : String(revisadoPor ?? '').trim() || null,
    revisado_en: estado === 'Pendiente' ? null : new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('excusas')
    .update(updatePayload)
    .eq('id', excusaId)
    .select(
      'id, aprendiz_id, fecha, motivo, estado, observacion_admin, revisado_por, revisado_en'
    )
    .single();

  if (error) throw mapSupabaseError(error, 'No se pudo actualizar el estado de la excusa.');

  let asistencia = null;
  if (estado === 'Aprobada' && marcarAsistio && aprendizId && fecha) {
    asistencia = await upsertAsistencia({
      aprendizId,
      fecha,
      estado: 'Asistió',
    });
  }

  return { excusa: data, asistencia };
}

/**
 * Elimina una excusa médica y su archivo soporte privado en Storage si existe.
 */
export async function deleteExcusa({ excusaId, archivoPath = '' }) {
  const supabase = requireClient();
  if (!excusaId) throw new Error('Excusa no válida.');

  const { error } = await supabase.from('excusas').delete().eq('id', excusaId);
  if (error) throw mapSupabaseError(error, 'No se pudo eliminar la excusa médica.');

  if (archivoPath) {
    await supabase.storage.from(EXCUSES_BUCKET).remove([archivoPath]).catch(() => null);
  }
}

// ============================================================================
// Módulo de Portería / Vigilantes (Kiosko sin inicio de sesión por token)
// ============================================================================

function generateSecureToken() {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Obtiene los ingresos de portería de una lista de aprendices en una fecha específica.
 * Devuelve un mapa { [aprendiz_id]: ingreso }. Si la tabla aún no existe, retorna {}.
 */
export async function fetchIngresosPorteriaByFecha(aprendizIds, fecha) {
  if (!aprendizIds || aprendizIds.length === 0 || !fecha) return {};
  const supabase = requireClient();

  const result = {};
  const chunkSize = 200;

  for (let i = 0; i < aprendizIds.length; i += chunkSize) {
    const chunk = aprendizIds.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from('ingresos_porteria')
      .select('id, aprendiz_id, fecha, hora_ingreso, punto_acceso')
      .eq('fecha', fecha)
      .in('aprendiz_id', chunk);

    if (error) {
      if (
        error.code === '42P01' ||
        String(error.message ?? '').includes('ingresos_porteria')
      ) {
        return {};
      }
      throw mapSupabaseError(error, 'Error al cargar ingresos de portería.');
    }

    for (const row of data ?? []) {
      result[row.aprendiz_id] = row;
    }
  }

  return result;
}

/**
 * Lista los enlaces/tokens de portería configurados (solo Superadmin).
 */
export async function fetchPorteriaTokens() {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('porteria_tokens')
    .select('id, nombre, centro_id, token, activo, creado_en, ultimo_uso')
    .order('creado_en', { ascending: false });

  if (error) throw mapSupabaseError(error, 'Error al consultar los enlaces de portería.');
  return data ?? [];
}

/**
 * Crea un nuevo enlace de portería con llave secreta única (solo Superadmin).
 */
export async function createPorteriaToken(nombre = 'Portería Principal', centroId = null) {
  const supabase = requireClient();
  const cleanNombre = String(nombre ?? '').trim() || 'Portería Principal';
  const token = generateSecureToken();
  const payload = { nombre: cleanNombre, token, activo: true };
  if (centroId) {
    payload.centro_id = Number(centroId);
  }

  const { data, error } = await supabase
    .from('porteria_tokens')
    .insert(payload)
    .select('id, nombre, centro_id, token, activo, creado_en, ultimo_uso')
    .single();

  if (error) throw mapSupabaseError(error, 'No se pudo crear el enlace de portería.');
  return data;
}

/**
 * Regenera la llave secreta de un enlace de portería (revoca el anterior al instante).
 */
export async function regeneratePorteriaToken(id) {
  const supabase = requireClient();
  const nextToken = generateSecureToken();

  const { data, error } = await supabase
    .from('porteria_tokens')
    .update({ token: nextToken, activo: true })
    .eq('id', id)
    .select('id, nombre, token, activo, creado_en, ultimo_uso')
    .single();

  if (error) throw mapSupabaseError(error, 'No se pudo regenerar la llave de portería.');
  return data;
}

/**
 * Activa o desactiva un enlace de portería sin eliminarlo.
 */
export async function togglePorteriaToken(id, activo) {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('porteria_tokens')
    .update({ activo: Boolean(activo) })
    .eq('id', id)
    .select('id, nombre, token, activo, creado_en, ultimo_uso')
    .single();

  if (error) throw mapSupabaseError(error, 'No se pudo actualizar el estado del enlace.');
  return data;
}

/**
 * Elimina un enlace de portería permanentemente.
 */
export async function deletePorteriaToken(id) {
  const supabase = requireClient();
  const { error } = await supabase.from('porteria_tokens').delete().eq('id', id);
  if (error) throw mapSupabaseError(error, 'No se pudo eliminar el enlace de portería.');
}

/**
 * Valida un token de portería desde el modo Kiosko (sin inicio de sesión).
 */
export async function validatePorteriaToken(token) {
  const supabase = requireClient();
  const { data, error } = await supabase.rpc('validar_token_porteria', {
    p_token: String(token ?? '').trim(),
  });

  if (error) throw mapSupabaseError(error, 'Error al validar el enlace de portería.');
  return data || { valid: false };
}

/**
 * Registra el ingreso de un aprendiz desde la pantalla de Portería.
 */
export async function registrarIngresoPorteria(token, documento, puntoAcceso = null) {
  const supabase = requireClient();
  const payload = {
    p_token: String(token ?? '').trim(),
    p_documento: String(documento ?? '').trim(),
  };
  if (puntoAcceso) {
    payload.p_punto_acceso = String(puntoAcceso).trim();
  }
  const { data, error } = await supabase.rpc('registrar_ingreso_porteria', payload);

  if (error) throw mapSupabaseError(error, 'Error al registrar el ingreso en portería.');
  return data;
}

/**
 * Obtiene los últimos ingresos registrados hoy en portería para la vista del vigilante.
 */
export async function fetchUltimosIngresosPorteria(token, limit = 8) {
  const supabase = requireClient();
  const { data, error } = await supabase.rpc('obtener_ultimos_ingresos_porteria', {
    p_token: String(token ?? '').trim(),
    p_limit: limit,
  });

  if (error) throw mapSupabaseError(error, 'Error al cargar los últimos ingresos.');
  return data || { valid: false, items: [], total_hoy: 0 };
}

/**
 * Obtiene el reporte completo de ingresos de portería para una fecha dada (solo administradores),
 * incluyendo los datos del aprendiz (documento, nombre, ficha, programa formativo y sede).
 */
export async function fetchReportePorteriaByFecha(fecha) {
  if (!fecha) return [];
  const supabase = requireClient();

  const pageSize = 1000;
  let from = 0;
  const allRows = [];

  while (true) {
    const { data, error } = await supabase
      .from('ingresos_porteria')
      .select(
        'id, aprendiz_id, fecha, hora_ingreso, punto_acceso, creado_en, aprendices!inner(id, documento, nombre, numero_ficha, programa_formativo, centro_id)'
      )
      .eq('fecha', fecha)
      .order('hora_ingreso', { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) throw mapSupabaseError(error, 'Error al cargar el reporte de portería.');

    const rows = data ?? [];
    for (const row of rows) {
      const aprendiz = Array.isArray(row.aprendices) ? row.aprendices[0] : row.aprendices;
      if (!aprendiz) continue;
      allRows.push({
        id: row.id,
        aprendiz_id: row.aprendiz_id,
        fecha: row.fecha,
        hora_ingreso: row.hora_ingreso,
        punto_acceso: row.punto_acceso || 'Portería SENA',
        creado_en: row.creado_en,
        documento: aprendiz.documento,
        nombre: aprendiz.nombre,
        numero_ficha: String(aprendiz.numero_ficha ?? '').trim() || 'Sin ficha',
        programa_formativo: String(aprendiz.programa_formativo ?? '').trim() || '',
        centro_id: aprendiz.centro_id ?? null,
      });
    }

    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return allRows;
}

// ============================================================================
// Módulo de Permisos de Salida (solicitud, aprobación, soporte y Portería)
// ============================================================================

const PERMISOS_SALIDA_BUCKET = 'permisos-salida';

async function uploadPermisoSalidaArchivo(documento, file) {
  const { ext, mime } = validateExcusaFile(file);
  const supabase = requireClient();
  const cleanDoc = String(documento ?? '').replace(/\D/g, '');
  if (cleanDoc.length < 6 || cleanDoc.length > 12) {
    throw new Error('Número de documento inválido para adjuntar soporte.');
  }

  const randomSuffix = Math.random().toString(36).slice(2, 10);
  const uniqueName = `${Date.now()}-${randomSuffix}.${ext}`;
  const archivoPath = `${cleanDoc}/${uniqueName}`;

  const { error } = await supabase.storage.from(PERMISOS_SALIDA_BUCKET).upload(archivoPath, file, {
    upsert: false,
    contentType: mime,
  });

  if (error) {
    throw mapSupabaseError(error, 'No se pudo subir el soporte del permiso de salida.');
  }

  return {
    archivoPath,
    archivoNombre: String(file.name || uniqueName).slice(0, 180),
    archivoMime: mime,
    archivoSize: file.size,
  };
}

/**
 * Solicita un permiso de salida desde el Portal Aprendiz (RPC SECURITY DEFINER).
 */
export async function registrarPermisoSalidaAprendiz({
  documento,
  fecha,
  horaSalida = '',
  motivo,
  file = null,
}) {
  const supabase = requireClient();
  const cleanDoc = String(documento ?? '').replace(/\D/g, '');
  if (cleanDoc.length < 6 || cleanDoc.length > 12) {
    throw new Error('Ingresa un número de documento válido de 6 a 12 dígitos.');
  }
  const cleanMotivo = String(motivo ?? '').trim();
  if (cleanMotivo.length < 5) {
    throw new Error('Escribe el motivo del permiso de salida (mínimo 5 caracteres).');
  }

  let uploaded = null;
  if (file) {
    uploaded = await uploadPermisoSalidaArchivo(cleanDoc, file);
  }

  const normalizedTime = horaSalida && /^\d{2}:\d{2}/.test(horaSalida) ? horaSalida : null;

  const { data, error } = await supabase.rpc('registrar_permiso_salida_aprendiz', {
    p_documento: cleanDoc,
    p_fecha: fecha || null,
    p_hora_salida: normalizedTime,
    p_motivo: cleanMotivo,
    p_archivo_path: uploaded?.archivoPath ?? null,
    p_archivo_nombre: uploaded?.archivoNombre ?? null,
    p_archivo_mime: uploaded?.archivoMime ?? null,
    p_archivo_size: uploaded?.archivoSize ?? null,
  });

  if (error) throw mapSupabaseError(error, 'No se pudo enviar la solicitud de permiso de salida.');
  if (!data?.ok) {
    throw new Error(data?.mensaje || 'No se pudo registrar el permiso de salida.');
  }
  return data;
}

/**
 * Consulta los permisos de salida recientes de un aprendiz (Portal Aprendiz).
 */
export async function consultarPermisosSalidaAprendiz(documento, limit = 10) {
  const supabase = requireClient();
  const cleanDoc = String(documento ?? '').replace(/\D/g, '');
  if (cleanDoc.length < 6 || cleanDoc.length > 12) return [];

  const { data, error } = await supabase.rpc('consultar_permisos_salida_aprendiz', {
    p_documento: cleanDoc,
    p_limit: limit,
  });

  if (error) return [];
  return Array.isArray(data?.items) ? data.items : [];
}

/**
 * Permite a un administrador subir o registrar un permiso de salida directamente (aprobado por defecto).
 */
export async function createPermisoSalidaAdmin({
  aprendizId,
  documento,
  fecha,
  horaSalida = '',
  motivo,
  estado = 'Aprobado',
  observacion = '',
  autorizadoPor = '',
  file = null,
}) {
  const supabase = requireClient();
  if (!aprendizId) throw new Error('Selecciona un aprendiz válido.');
  const cleanMotivo = String(motivo ?? '').trim();
  if (cleanMotivo.length < 5) {
    throw new Error('Escribe el motivo del permiso de salida (mínimo 5 caracteres).');
  }

  let uploaded = null;
  if (file) {
    uploaded = await uploadPermisoSalidaArchivo(documento, file);
  }

  const normalizedEstado = ['Pendiente', 'Aprobado', 'Denegado'].includes(estado)
    ? estado
    : 'Aprobado';
  const normalizedTime = horaSalida && /^\d{2}:\d{2}/.test(horaSalida) ? horaSalida : null;
  const cleanObs = String(observacion ?? '').trim();

  const payload = {
    aprendiz_id: aprendizId,
    fecha: fecha || undefined,
    hora_salida_autorizada: normalizedTime,
    motivo: cleanMotivo,
    estado: normalizedEstado,
    archivo_path: uploaded?.archivoPath ?? null,
    archivo_nombre: uploaded?.archivoNombre ?? null,
    archivo_mime: uploaded?.archivoMime ?? null,
    archivo_size: uploaded?.archivoSize ?? null,
    observacion_admin: cleanObs || null,
    autorizado_por:
      normalizedEstado === 'Pendiente' ? null : String(autorizadoPor ?? '').trim() || null,
    autorizado_en: normalizedEstado === 'Pendiente' ? null : new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('permisos_salida')
    .insert(payload)
    .select(
      'id, aprendiz_id, fecha, hora_salida_autorizada, motivo, estado, archivo_path, archivo_nombre, archivo_mime, archivo_size, observacion_admin, autorizado_por, autorizado_en, hora_salida_real, punto_salida, salida_registrada_en, creado_en'
    )
    .single();

  if (error) throw mapSupabaseError(error, 'No se pudo guardar el permiso de salida.');
  return data;
}

/**
 * Busca aprendices por documento o nombre (para subir un permiso de salida rápidamente desde Admin).
 */
export async function searchAprendicesQuick(query, limit = 15) {
  const supabase = requireClient();
  const clean = String(query ?? '').trim();
  if (clean.length < 2) return [];

  const onlyDigits = clean.replace(/\D/g, '');
  let req = supabase
    .from('aprendices')
    .select('id, documento, nombre, numero_ficha, programa_formativo')
    .limit(limit);

  if (onlyDigits.length >= 3 && onlyDigits === clean) {
    req = req.ilike('documento', `%${onlyDigits}%`);
  } else {
    req = req.or(`nombre.ilike.%${clean}%,documento.ilike.%${clean}%,numero_ficha.ilike.%${clean}%`);
  }

  const { data, error } = await req.order('nombre', { ascending: true });
  if (error) throw mapSupabaseError(error, 'Error al buscar aprendices.');
  return data ?? [];
}

/**
 * Lista los permisos de salida para administradores (con filtros opcionales por fecha y estado).
 */
export async function fetchPermisosSalidaAdmin({ fecha = '', estado = 'Todos' } = {}) {
  const supabase = requireClient();
  let query = supabase
    .from('permisos_salida')
    .select(
      'id, aprendiz_id, fecha, hora_salida_autorizada, motivo, estado, archivo_path, archivo_nombre, archivo_mime, archivo_size, observacion_admin, autorizado_por, autorizado_en, hora_salida_real, punto_salida, salida_registrada_en, creado_en, aprendices!inner(id, documento, nombre, numero_ficha, programa_formativo, centro_id)'
    )
    .order('fecha', { ascending: false })
    .order('creado_en', { ascending: false })
    .limit(300);

  if (fecha) {
    query = query.eq('fecha', fecha);
  }
  if (estado && estado !== 'Todos') {
    query = query.eq('estado', estado);
  }

  const { data, error } = await query;
  if (error) throw mapSupabaseError(error, 'Error al cargar los permisos de salida.');

  return (data ?? []).map((row) => {
    const aprendiz = Array.isArray(row.aprendices) ? row.aprendices[0] : row.aprendices;
    return {
      ...row,
      documento: aprendiz?.documento || '',
      nombre: aprendiz?.nombre || '',
      numero_ficha: String(aprendiz?.numero_ficha ?? '').trim() || 'Sin ficha',
      programa_formativo: String(aprendiz?.programa_formativo ?? '').trim() || '',
      centro_id: aprendiz?.centro_id ?? null,
    };
  });
}

/**
 * Cuenta los permisos de salida pendientes de aprobación (badge en navegación).
 */
export async function fetchPendingPermisosSalidaCount() {
  const supabase = requireClient();
  const { count, error } = await supabase
    .from('permisos_salida')
    .select('id', { count: 'exact', head: true })
    .eq('estado', 'Pendiente');

  if (error) return 0;
  return count ?? 0;
}

/**
 * Aprueba, deniega o devuelve a pendiente un permiso de salida.
 */
export async function revisarPermisoSalida({
  permisoId,
  estado,
  observacion = '',
  autorizadoPor = '',
}) {
  const supabase = requireClient();
  if (!permisoId) throw new Error('Permiso no válido.');
  if (!['Aprobado', 'Denegado', 'Pendiente'].includes(estado)) {
    throw new Error('Estado inválido.');
  }

  const cleanObs = String(observacion ?? '').trim();
  const { data, error } = await supabase
    .from('permisos_salida')
    .update({
      estado,
      observacion_admin: cleanObs || null,
      autorizado_por: estado === 'Pendiente' ? null : String(autorizadoPor ?? '').trim() || null,
      autorizado_en: estado === 'Pendiente' ? null : new Date().toISOString(),
    })
    .eq('id', permisoId)
    .select(
      'id, aprendiz_id, fecha, hora_salida_autorizada, motivo, estado, observacion_admin, autorizado_por, autorizado_en, hora_salida_real, punto_salida'
    )
    .single();

  if (error) throw mapSupabaseError(error, 'No se pudo actualizar el permiso de salida.');
  return data;
}

/**
 * Obtiene un enlace firmado temporal para ver/descargar el soporte de un permiso de salida.
 */
export async function getPermisoSalidaSignedUrl(archivoPath, expiresInSeconds = 300) {
  const supabase = requireClient();
  if (!archivoPath) throw new Error('Este permiso no tiene soporte adjunto.');

  const { data, error } = await supabase.storage
    .from(PERMISOS_SALIDA_BUCKET)
    .createSignedUrl(archivoPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw mapSupabaseError(error, 'No se pudo generar el enlace seguro del soporte.');
  }
  return data.signedUrl;
}

/**
 * Elimina un permiso de salida y su soporte en Storage si existe.
 */
export async function deletePermisoSalida({ permisoId, archivoPath = '' }) {
  const supabase = requireClient();
  if (!permisoId) throw new Error('Permiso no válido.');

  const { error } = await supabase.from('permisos_salida').delete().eq('id', permisoId);
  if (error) throw mapSupabaseError(error, 'No se pudo eliminar el permiso de salida.');

  if (archivoPath) {
    await supabase.storage.from(PERMISOS_SALIDA_BUCKET).remove([archivoPath]).catch(() => null);
  }
}

/**
 * Verifica en Portería si el aprendiz tiene un permiso de salida aprobado hoy y registra su salida.
 */
export async function verificarSalidaPorteria(token, documento, puntoAcceso = null) {
  const supabase = requireClient();
  const payload = {
    p_token: String(token ?? '').trim(),
    p_documento: String(documento ?? '').trim(),
  };
  if (puntoAcceso) {
    payload.p_punto_acceso = String(puntoAcceso).trim();
  }
  const { data, error } = await supabase.rpc('verificar_salida_porteria', payload);
  if (error) throw mapSupabaseError(error, 'Error al verificar el permiso de salida.');
  return data;
}
