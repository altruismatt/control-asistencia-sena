export const ROLE_LABELS = {
  superadmin: {
    title: 'Superadministrador',
    summary:
      'Control total del sistema: gestionas centros, fichas, asistencia diaria, reportes y administras los permisos de todos los usuarios.',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-900',
    permissions: [
      'Crear, editar y eliminar Centros de Formación',
      'Cargar fichas (PDF, Excel, Word, CSV, TXT, HTML, Pegar o Manual)',
      'Editar fichas, retirar aprendices y borrar fichas completas',
      'Tomar asistencia en un toque y exportar Excel Completo / Faltas y Tarde / CSV',
      'Revisar excusas médicas (ver soporte, aprobar o denegar)',
      'Asignar, cambiar y revocar roles desde la pestaña Permisos',
    ],
    restrictions: [
      'No puedes quitarte el rol Superadmin si eres el único en el sistema ni borrar tu propia sesión activa.',
    ],
  },
  administrador: {
    title: 'Administrador (Instructor)',
    summary:
      'Acceso operativo completo para gestionar centros, fichas, aprendices, toma de asistencia diaria y exportación de reportes.',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    permissions: [
      'Crear, editar, seleccionar y eliminar Centros de Formación',
      'Importar fichas desde PDF, Excel, Word, CSV, TXT, HTML o registro manual',
      'Editar número de ficha, programa formativo, datos de aprendices o retirarlos',
      'Tomar asistencia en un toque y exportar Excel Completo / Faltas y Tarde / CSV',
      'Revisar excusas médicas (abrir soporte privado, aprobar o denegar)',
      'Previsualizar el portal de solo lectura mediante Vista Aprendiz',
    ],
    restrictions: [
      'No tienes acceso a la pestaña Permisos ni puedes cambiar roles de otros usuarios (exclusivo de Superadmin).',
    ],
  },
  aprendiz: {
    title: 'Aprendiz (Solo lectura + Excusas)',
    summary:
      'Acceso de consulta personal: ves tu información básica, tu estado de asistencia por fecha y puedes radicar excusas médicas sin modificar registros de asistencia.',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-800',
    permissions: [
      'Consultar tu estado de asistencia del día o de cualquier fecha anterior',
      'Ver tu Centro de Formación, número de Ficha, Programa Formativo y hora de registro',
      'Revisar tu historial de los últimos 7 registros marcados',
      'Subir excusas médicas (PDF o imagen) con la causa de la falta y consultar su estado (Pendiente, Aprobada o Denegada)',
    ],
    restrictions: [
      'No puedes marcar, editar ni borrar asistencias',
      'No puedes aprobar ni denegar excusas médicas',
      'No puedes ver los documentos, excusas ni registros de otros aprendices',
      'No tienes acceso a cargar fichas, centros, exportaciones ni permisos',
    ],
  },
  visitante: {
    title: 'Acceso por Roles (Sin sesión iniciada)',
    summary:
      'Pantalla de inicio segura: inicia sesión o crea tu cuenta para entrar a la pantalla correspondiente a tu rol.',
    badgeClass: 'border-slate-200 bg-slate-50 text-slate-700',
    permissions: [
      'Iniciar sesión con correo y contraseña para abrir tu panel según tu rol',
      'Crear cuenta nueva (inicia con rol Aprendiz)',
      'Consultar asistencia básica y radicar excusa por documento si el acceso rápido está habilitado',
    ],
    restrictions: [
      'Sin iniciar sesión como Administrador o Superadmin no se puede leer ni modificar ninguna tabla de la base de datos.',
    ],
  },
};

/**
 * Construye las secciones detalladas del manual acordes al rol y permisos efectivos del usuario.
 */
export function buildSectionsForRole(effectiveRole) {
  if (effectiveRole === 'visitante') {
    return [
      {
        id: 'login-roles',
        iconName: 'lock',
        title: '1. Cómo funciona el acceso por roles',
        lead: 'Al iniciar sesión, la aplicación consulta tu perfil en Supabase y abre automáticamente la pantalla autorizada para tu cuenta.',
        steps: [
          'Superadministrador: accede a todo el panel de administración y a la pestaña Permisos para otorgar o cambiar roles.',
          'Administrador (Instructor): gestiona Centros, Fichas, toma asistencia en un toque, revisa excusas y exporta reportes en Excel/CSV.',
          'Aprendiz: consulta únicamente su información básica, su asistencia y radica excusas médicas.',
          '¿Olvidaste tu contraseña?: en la pantalla de ingreso toca "¿Olvidaste tu contraseña?", escribe tu correo y abre el enlace de recuperación para crear una contraseña nueva.',
        ],
        tips: [
          'Si te registras en "Crear cuenta", tu usuario nace automáticamente como Aprendiz por seguridad, salvo que el Superadministrador ya haya pre-autorizado tu correo como Administrador.',
        ],
      },
      {
        id: 'consulta-aprendiz-publica',
        iconName: 'eye',
        title: '2. Consulta rápida de Aprendiz',
        lead: 'Permite revisar tu estado de asistencia sin permisos de edición.',
        steps: [
          'Pulsa "Soy aprendiz y quiero consultar solo con mi documento" debajo del formulario.',
          'Escribe tu número de documento (6 a 12 dígitos), selecciona la fecha y toca "Consultar asistencia".',
          'Verás tu nombre, centro, ficha, programa, estado del día, hora exacta de marca y últimos 7 registros.',
        ],
        tips: [
          'Por privacidad, la consulta solo devuelve datos cuando el documento coincide exactamente y nunca muestra compañeros de clase.',
        ],
      },
    ];
  }

  if (effectiveRole === 'aprendiz') {
    return [
      {
        id: 'consultar-asistencia',
        iconName: 'eye',
        title: '1. Cómo consultar tu asistencia diaria',
        lead: 'Tu pantalla muestra únicamente tus datos básicos y tu registro en modo de solo lectura.',
        steps: [
          'En "Número de Documento", escribe tu cédula o tarjeta de identidad sin puntos ni espacios (6 a 12 dígitos). Si tu correo ya tiene el documento vinculado, la consulta se cargará sola al entrar.',
          'En "Fecha", deja la fecha de hoy o elige un día anterior para revisar asistencias pasadas (usa "Hoy" para volver rápido al día actual).',
          'Pulsa "Consultar asistencia" para ver el resultado actualizado en tiempo real desde la nube.',
        ],
        tips: [
          'Si usas el celular, el campo de documento abre automáticamente el teclado numérico.',
        ],
      },
      {
        id: 'significado-estados',
        iconName: 'list',
        title: '2. Qué significa cada estado y el historial',
        lead: 'Cada registro refleja exactamente lo que marcó tu instructor y la hora local exacta.',
        steps: [
          'Asistió (verde): asistencia confirmada a tiempo junto con la hora de registro.',
          'Llegada tarde (amarillo): ingreso registrado con retraso y la hora exacta en que se marcó.',
          'Falta (rojo): ausencia registrada para esa fecha.',
          'Pendiente (gris): tu instructor aún no ha registrado tu asistencia en esa fecha.',
          'Últimos registros recientes: debajo de tus datos verás hasta tus últimos 7 registros marcados para llevar tu propio control.',
        ],
        tips: [
          'Si notas un error en tu estado o aparece "No encontramos un aprendiz", comunícate directamente con tu instructor para que lo revise en su panel.',
        ],
      },
      {
        id: 'excusas-aprendiz',
        iconName: 'fileText',
        title: '3. Cómo subir una excusa médica o justificar una falta',
        lead: 'Si faltaste o tuviste una incapacidad médica, puedes enviar tu soporte y explicación directamente desde tu portal.',
        steps: [
          'Primero consulta tu asistencia con tu número de documento para validar tus datos.',
          'En la sección "Excusa médica o justificación de falta", selecciona la fecha de la inasistencia o novedad.',
          'Pulsa "Subir excusa médica" para adjuntar tu incapacidad o comprobante (PDF, JPG, PNG o WEBP de hasta 5 MB).',
          'Escribe de forma clara la causa o motivo de la ausencia y toca "Enviar excusa para revisión".',
          'En "Mis excusas radicadas" verás si tu solicitud está Pendiente de revisión, Aprobada o Denegada junto con la observación del instructor.',
        ],
        tips: [
          'Tus archivos médicos se guardan en un almacenamiento privado: únicamente los instructores/administradores autorizados pueden abrirlos para revisarlos.',
        ],
      },
      {
        id: 'privacidad-aprendiz',
        iconName: 'lock',
        title: '4. Seguridad y privacidad de tu cuenta',
        lead: 'Tu rol tiene bloqueado cualquier cambio directo sobre asistencias o excusas de otros.',
        steps: [
          'No puedes modificar estados de asistencia, editar fichas ni eliminar registros.',
          'No es posible ver los listados, documentos, excusas ni asistencias de otros aprendices.',
          'Cuando termines de revisar en un computador compartido, pulsa "Salir" arriba a la derecha.',
        ],
        tips: [],
      },
    ];
  }

  const sections = [
    {
      id: 'centros',
      iconName: 'landmark',
      title: '1. Gestión de Centros de Formación (Centros)',
      lead: 'Todo el sistema filtra las fichas según el Centro de Formación que tengas seleccionado.',
      steps: [
        'Abre la pestaña "Centros".',
        'Escribe el nombre del Centro y pulsa "Agregar Centro" para registrarlo en Supabase.',
        'Usa "Seleccionar" para activar un centro, el ícono de lápiz para renombrarlo o los botones rápidos "Asistencia" y "Cargar ficha".',
        'Por seguridad de datos, un centro solo puede eliminarse si no tiene aprendices asociados.',
      ],
      tips: [
        'Tu último centro y ficha seleccionados se recuerdan automáticamente en tu navegador al volver a entrar.',
      ],
    },
    {
      id: 'cargar-ficha',
      iconName: 'fileUp',
      title: '2. Cargar o Actualizar Fichas (Cargar Ficha)',
      lead: 'Importa listados desde múltiples documentos directamente en el navegador con vista previa editable.',
      steps: [
        'Selecciona el "1. Centro de Formación", escribe el "2. Número de Ficha" y el "3. Nombre del Programa Formativo" (si subes un reporte de SOFIA Plus, la app intenta detectar la ficha y el programa automáticamente).',
        'En "Subir Archivo", selecciona o arrastra archivos PDF, Excel (.xlsx, .xls, .ods), Word (.docx), CSV, TXT o HTML. También puedes usar "Pegar Listado" (copiando desde Excel/Word) o "Manual".',
        'Revisa la "Vista previa editable": si el archivo repite al mismo aprendiz varias veces (por ejemplo en reportes de competencias o juicios), se depura automáticamente para cargarlo una sola vez.',
        'Pulsa "Guardar aprendices" para ejecutar un upsert seguro en Supabase (si el documento ya existía, actualiza su ficha, centro y nombre).',
      ],
      tips: [
        'Los archivos .doc antiguos (Word 97-2003) deben guardarse como .docx o PDF desde Word antes de subirlos.',
      ],
    },
    {
      id: 'tomar-asistencia',
      iconName: 'list',
      title: '3. Toma de Asistencia Rápida (Asistencia)',
      lead: 'Optimizada para usar con una mano en celulares y con tarjetas responsivas en PC.',
      steps: [
        'En la parte superior elige Centro de Formación, Ficha y Fecha (por defecto la fecha local actual).',
        'Usa el buscador fijo superior ("Buscar documento o nombre..."): en celular abre teclado numérico y filtra sin distinguir tildes. Toca la X para limpiar rápido.',
        'En cada tarjeta toca un botón grande: "Asistió", "Llegada tarde" o "Falta". Se guarda al instante en Supabase registrando la hora exacta actual.',
        'Si te equivocaste de aprendiz, puedes tocar otro estado para actualizarlo o pulsar la flecha curva de deshacer junto a la hora para devolverlo a Pendiente.',
        'Toca las tarjetas de conteo superiores (Total, Asistieron, Tarde, Faltas, Faltas/Tarde, Pendientes) para filtrar la lista por ese estado.',
      ],
      tips: [
        'Puedes tocar "Vista Aprendiz" en el encabezado para probar cómo ven el portal los aprendices y luego volver con "Panel Admin".',
      ],
    },
    {
      id: 'editar-borrar-ficha',
      iconName: 'sliders',
      title: '4. Editar Ficha, Retirar Aprendiz o Borrar Ficha',
      lead: 'Administra novedades académicas sin volver a importar todo el archivo.',
      steps: [
        'En "Asistencia", justo debajo de los filtros, pulsa "Programa" / "Asignar programa" para editar rápido el nombre del Programa Formativo.',
        'Pulsa "Editar / Borrar ficha" para abrir el panel de gestión completo de la ficha actual.',
        'Desde ese panel puedes: cambiar el número de ficha o programa, corregir el documento o nombre de un aprendiz, usar "Agregar aprendiz" para un ingreso nuevo o pulsar "Retirar" (con confirmación) si un aprendiz salió del programa.',
        'En la parte inferior ("Eliminar ficha completa") puedes usar "Borrar ficha" con doble confirmación para eliminar toda la ficha, sus aprendices y sus asistencias.',
      ],
      tips: [],
    },
    {
      id: 'exportacion',
      iconName: 'spreadsheet',
      title: '5. Exportación de Reportes en Excel y CSV',
      lead: 'Genera planillas listas para entregar o enviar a coordinación al finalizar la jornada.',
      steps: [
        'Excel Completo (.xlsx): descarga un libro con filtros de tabla (AutoFilter) y 3 hojas: "Asistencia del Día" (incluye columnas de Excusa y Motivo Excusa), "Faltas y Tarde" (solo novedades) y "Resumen" (totales y porcentaje de asistencia).',
        'Faltas y Tarde (N) (.xlsx): descarga un archivo Excel exclusivo con la tabla de aprendices que tuvieron Falta o Llegada tarde en la fecha elegida.',
        'CSV: descarga el listado del día en formato CSV UTF-8 compatible con Excel.',
      ],
      tips: [],
    },
    {
      id: 'excusas-admin',
      iconName: 'fileText',
      title: '6. Revisión de Excusas Médicas (Excusas)',
      lead: 'Centraliza las excusas enviadas por aprendices para verificar soportes médicos y aprobar o denegar cada solicitud.',
      steps: [
        'Abre la pestaña "Excusas" (muestra un contador numérico cuando hay solicitudes pendientes).',
        'Filtra por estado (Pendientes, Aprobadas, Denegadas o Todas), Centro de Formación, Ficha, Fecha o busca por nombre/documento/motivo.',
        'Pulsa "Ver soporte médico" para abrir de forma segura el PDF o imagen privada mediante un enlace temporal válido por 5 minutos.',
        'Escribe una observación opcional para el aprendiz y elige "Aprobar excusa" (puedes marcar la casilla para actualizar automáticamente la asistencia de ese día a Asistió) o "Denegar excusa".',
        'Si un aprendiz te entrega la incapacidad personalmente, usa "Registrar excusa" para cargarla manualmente seleccionando al aprendiz de la ficha activa.',
      ],
      tips: [
        'En la pestaña Asistencia, las tarjetas de aprendices que tengan excusa radicada en esa fecha muestran una etiqueta con su estado (Pendiente, Aprobada o Denegada).',
      ],
    },
  ];

  if (effectiveRole === 'superadmin') {
    sections.push(
      {
        id: 'permisos-superadmin',
        iconName: 'shield',
        title: '7. Gestión de Permisos y Roles (Exclusivo Superadmin)',
        lead: 'Solo tu rol puede otorgar, cambiar o revocar permisos de acceso desde la pestaña "Permisos".',
        steps: [
          'Abre la pestaña "Permisos".',
          'Para dar acceso a un nuevo instructor o aprendiz, escribe su correo electrónico, elige el rol ("Administrador", "Aprendiz" o "Superadmin") y pulsa "Guardar permiso".',
          'Si pre-autorizas un correo antes de que esa persona cree su cuenta en "Crear cuenta", heredará automáticamente ese rol al instante de registrarse.',
          'En la lista de usuarios registrados puedes cambiar el rol en cualquier momento con el selector de la derecha o eliminar el permiso (con confirmación).',
          'Si deseas que un Aprendiz vea su asistencia automáticamente al iniciar sesión sin digitar su cédula cada vez, ingresa su número de documento en el campo opcional "Documento".',
        ],
        tips: [
          'Como medida de seguridad contra bloqueos accidentales, no puedes quitarte el rol Superadmin si eres el único en el sistema.',
        ],
      },
      {
        id: 'seguridad-bd',
        iconName: 'lock',
        title: '8. Cómo funciona la seguridad en Supabase y Config BD',
        lead: 'Los permisos y soportes médicos están protegidos directamente en la base de datos (RLS) y almacenamiento privado.',
        steps: [
          'Las tablas centros_formacion, aprendices, asistencias, excusas y perfiles_usuarios tienen Row Level Security (RLS) activado: únicamente usuarios autenticados con rol Superadmin o Administrador pueden consultarlas o editarlas.',
          'Los archivos adjuntos de excusas médicas se almacenan en el bucket privado excusas-medicas: solo administradores autenticados pueden leer o abrir enlaces temporales firmados.',
          'Los usuarios con rol Aprendiz (o consultas sin sesión) solo pueden consultar su propio registro mediante consultar_asistencia_aprendiz y radicar excusas mediante registrar_excusa_aprendiz.',
          'En el botón de configuración (engranaje) puedes revisar la conexión con Supabase o copiar nuevamente el Script SQL de Migración.',
        ],
        tips: [
          'Si deseas cerrar el acceso anónimo por completo para que ni siquiera un aprendiz sin cuenta pueda consultar por documento, desactiva "Allow new users to sign up" en Supabase Auth y revoca el permiso anon sobre las funciones RPC.',
        ],
      }
    );
  }

  return sections;
}
