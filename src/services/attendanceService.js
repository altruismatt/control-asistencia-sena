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
    if (String(error.message).includes('centros_formacion')) {
      return new Error('Ya existe un Centro de Formación con ese nombre.');
    }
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
    String(error.message).includes('does not exist') ||
    String(error.message).includes('column')
  ) {
    return new Error(
      'Tu base de datos en Supabase necesita actualizarse. Abre Configuración y ejecuta el Script SQL de Migración.'
    );
  }
  return new Error(error.message || fallbackMessage);
}

/**
 * Obtiene todos los Centros de Formación ordenados alfabéticamente.
 */
export async function fetchCentros() {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('centros_formacion')
    .select('id, nombre, creado_en')
    .order('nombre', { ascending: true });

  if (error) throw mapSupabaseError(error, 'Error al cargar los Centros de Formación.');
  return data ?? [];
}

/**
 * Crea un nuevo Centro de Formación.
 */
export async function createCentro(nombre) {
  const supabase = requireClient();
  const cleanName = String(nombre ?? '').trim();
  if (!cleanName) throw new Error('Escribe el nombre del Centro de Formación.');

  const { data, error } = await supabase
    .from('centros_formacion')
    .insert({ nombre: cleanName })
    .select('id, nombre, creado_en')
    .single();

  if (error) throw mapSupabaseError(error, 'Error al crear el Centro de Formación.');
  return data;
}

/**
 * Actualiza el nombre de un Centro de Formación.
 */
export async function updateCentro(id, nombre) {
  const supabase = requireClient();
  const cleanName = String(nombre ?? '').trim();
  if (!cleanName) throw new Error('El nombre del centro no puede estar vacío.');

  const { data, error } = await supabase
    .from('centros_formacion')
    .update({ nombre: cleanName })
    .eq('id', id)
    .select('id, nombre, creado_en')
    .single();

  if (error) throw mapSupabaseError(error, 'Error al actualizar el Centro de Formación.');
  return data;
}

/**
 * Elimina un Centro de Formación si no tiene aprendices asociados.
 */
export async function deleteCentro(id) {
  const supabase = requireClient();
  const { error } = await supabase.from('centros_formacion').delete().eq('id', id);
  if (error) throw mapSupabaseError(error, 'Error al eliminar el Centro de Formación.');
}

/**
 * Obtiene las fichas únicas pertenecientes a un Centro de Formación con su programa formativo y total de aprendices.
 * Usa paginación para soportar centros con más de 1,000 aprendices.
 */
export async function fetchFichasByCentro(centroId) {
  if (!centroId) return [];
  const supabase = requireClient();

  const pageSize = 1000;
  let from = 0;
  const fichaMap = new Map();

  while (true) {
    const { data, error } = await supabase
      .from('aprendices')
      .select('numero_ficha, programa_formativo')
      .eq('centro_id', centroId)
      .range(from, from + pageSize - 1);

    if (error) throw mapSupabaseError(error, 'Error al consultar las fichas del centro.');

    const rows = data ?? [];
    for (const row of rows) {
      const ficha = String(row.numero_ficha ?? '').trim();
      if (!ficha) continue;
      const programa = String(row.programa_formativo ?? '').trim();
      const existing = fichaMap.get(ficha);
      if (existing) {
        existing.total_aprendices += 1;
        if (!existing.programa_formativo && programa) {
          existing.programa_formativo = programa;
        }
      } else {
        fichaMap.set(ficha, {
          numero_ficha: ficha,
          programa_formativo: programa,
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
 * Lista todos los aprendices de un Centro y Ficha específicos.
 */
export async function fetchAprendicesByFicha(centroId, numeroFicha) {
  if (!centroId || !numeroFicha) return [];
  const supabase = requireClient();

  const { data, error } = await supabase
    .from('aprendices')
    .select('id, centro_id, numero_ficha, programa_formativo, documento, nombre, creado_en')
    .eq('centro_id', centroId)
    .eq('numero_ficha', String(numeroFicha).trim())
    .order('nombre', { ascending: true });

  if (error) throw mapSupabaseError(error, 'Error al cargar los aprendices de la ficha.');
  return data ?? [];
}

/**
 * Guarda o actualiza masivamente aprendices en Supabase usando upsert por documento.
 */
export async function upsertAprendices(centroId, numeroFicha, aprendices, programaFormativo = '') {
  const supabase = requireClient();
  const cleanFicha = String(numeroFicha ?? '').trim();
  const cleanPrograma = String(programaFormativo ?? '').trim();

  if (!centroId) throw new Error('Selecciona un Centro de Formación.');
  if (!cleanFicha) throw new Error('Ingresa el número de Ficha.');

  const uniqueMap = new Map();
  for (const item of aprendices) {
    const doc = String(item.documento ?? '').trim();
    const nombre = String(item.nombre ?? '').trim();
    if (!doc || !nombre) continue;
    const record = {
      centro_id: Number(centroId),
      numero_ficha: cleanFicha,
      documento: doc,
      nombre,
    };
    if (cleanPrograma) {
      record.programa_formativo = cleanPrograma;
    }
    uniqueMap.set(doc, record);
  }

  const payload = Array.from(uniqueMap.values());
  if (payload.length === 0) {
    throw new Error('No hay aprendices válidos para guardar.');
  }

  const chunkSize = 200;
  const saved = [];

  for (let i = 0; i < payload.length; i += chunkSize) {
    const batch = payload.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from('aprendices')
      .upsert(batch, { onConflict: 'documento' })
      .select('id, centro_id, numero_ficha, programa_formativo, documento, nombre, creado_en');

    if (error) throw mapSupabaseError(error, 'Error al guardar la lista de aprendices.');
    if (data) saved.push(...data);
  }

  return saved;
}

/**
 * Actualiza el nombre del Programa Formativo y/o el número de Ficha para todos sus aprendices.
 */
export async function updateFichaInfo(centroId, currentFicha, { numeroFicha, programaFormativo }) {
  const supabase = requireClient();
  const oldFicha = String(currentFicha ?? '').trim();
  const nextFicha = String(numeroFicha ?? oldFicha).trim();
  const cleanPrograma = String(programaFormativo ?? '').trim();

  if (!centroId || !oldFicha || !nextFicha) {
    throw new Error('Selecciona un Centro y un número de Ficha válido.');
  }

  const { error } = await supabase
    .from('aprendices')
    .update({
      numero_ficha: nextFicha,
      programa_formativo: cleanPrograma || null,
    })
    .eq('centro_id', Number(centroId))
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
    .select('id, centro_id, numero_ficha, programa_formativo, documento, nombre, creado_en')
    .single();

  if (error) throw mapSupabaseError(error, 'Error al actualizar el aprendiz.');
  return data;
}

/**
 * Actualiza el nombre del Programa Formativo para todos los aprendices de una Ficha en un Centro.
 */
export async function updateFichaPrograma(centroId, numeroFicha, programaFormativo) {
  const result = await updateFichaInfo(centroId, numeroFicha, {
    numeroFicha,
    programaFormativo,
  });
  return result.programaFormativo;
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
 * Elimina por completo una ficha de un centro (todos sus aprendices y sus asistencias).
 */
export async function deleteFicha(centroId, numeroFicha) {
  const supabase = requireClient();
  const cleanFicha = String(numeroFicha ?? '').trim();

  if (!centroId || !cleanFicha) {
    throw new Error('Selecciona un Centro y una Ficha válidos.');
  }

  const { data: students, error: fetchError } = await supabase
    .from('aprendices')
    .select('id')
    .eq('centro_id', Number(centroId))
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
    .eq('centro_id', Number(centroId))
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
