import type { Course, Department, Gender, Orientation, Status, Topic, Trait, Value } from '../lib/api'

const topics: Record<Topic, string> = {
  reading: 'Lectura', music: 'Música', friends: 'Amistades', sport: 'Deporte', party: 'Fiesta',
  studies: 'Estudios', films: 'Películas y series', family: 'Familia', fashion: 'Moda y estética',
}
const values: Record<Value, string> = {
  honesty: 'Honestidad', loyalty: 'Lealtad', humor: 'Humor', equality: 'Igualdad',
  future: 'Tener planes de futuro', communication: 'Comunicación', intimacy: 'Intimidad y afecto',
}
const departments: Record<Department, string> = {
  analysis: 'Análisis', algebra: 'Álgebra', geometry: 'Geometría', statistics: 'Estadística', applied: 'Aplicada',
}
const traits: Record<Trait, { a: string; b: string }> = {
  intro_extro: { a: 'Introvertida', b: 'Extrovertida' },
  sensitive_cold: { a: 'Sensible', b: 'Fría' },
  rational_emotional: { a: 'Racional', b: 'Emocional' },
  open_reserved: { a: 'Abierta', b: 'Reservada' },
  jealous_calm: { a: 'Celosa', b: 'Tranquila' },
  competitive_easygoing: { a: 'Competitiva', b: 'Conformista' },
  impulsive_reflective: { a: 'Impulsiva', b: 'Reflexiva' },
  affectionate_distant: { a: 'Cariñosa', b: 'Distante' },
  traditional_modern: { a: 'Tradicional', b: 'Moderna' },
}
const courses: Record<Course, string> = {
  '1': '1.º', '2': '2.º', '3': '3.º', '4': '4.º', '5': '5.º', master: 'Máster', phd: 'Doctorado',
}
const genders: Record<Gender, string> = {
  man: 'Hombre', woman: 'Mujer', nonbinary: 'No binarie', undisclosed: 'Prefiero no decirlo', other: 'Otro',
}
const orientations: Record<Orientation, string> = {
  hetero: 'Heterosexual', homo: 'Homosexual', bi: 'Bisexual', pan: 'Pansexual', ace: 'Asexual',
  other: 'Otra', undisclosed: 'Prefiero no decirlo',
}
const statuses: Record<Status, string> = {
  single: 'Soltero/a', couple: 'En pareja', complicated: 'Es complicado',
}

export const es = {
  locale: 'es-ES',
  title: 'matecena · edición San Valentín',
  edition: 'edición San Valentín',
  switchLang: 'Canvia a valencià',
  nav: { label: 'Navegación principal', test: 'Test', ranking: 'Ranking', profile: 'Perfil' },
  topics, values, departments, traits, courses, genders, orientations, statuses,
  common: {
    loading: 'Cargando…', retry: 'Reintentar', cancel: 'Cancelar', back: 'Volver', save: 'Guardar',
    saved: 'Guardado', close: 'Cerrar', choose: 'Elige una opción', specify: 'Escribe cuál', all: 'Todos',
  },
  auth: {
    intro: 'Haz el test y descubre con quién de la facultad encajas mejor.',
    login: 'Iniciar sesión', register: 'Crear cuenta', username: 'Usuario', password: 'Contraseña',
    usernameHint: 'De 3 a 30 letras sin acentos, números, guiones o guiones bajos.',
    passwordHint: 'Mínimo 8 caracteres.',
    consent: 'Tengo 17 años o más y acepto que se guarden mis datos y que los demás usuarios registrados vean mi perfil, incluida mi orientación sexual.',
    forgot: '¿Has olvidado la contraseña? Pide a un matedancer que te la cambie.',
    privacy: 'Privacidad',
  },
  confirm: {
    title: '¿Seguro que quieres enviar ya?',
    body: 'No se puede cambiar. Si hay algún problema, contacta con algún matedancer.',
    yes: 'Sí, enviar',
  },
  profile: {
    title: 'Tu perfil', createTitle: 'Crea tu perfil',
    createIntro: 'El resto de participantes verá estos datos. Revísalos bien: después no se pueden cambiar.',
    full_name: 'Nombre completo', birth_year: 'Año de nacimiento', course: 'Curso',
    orientation: 'Orientación sexual', gender: 'Género', status: 'Situación',
    readPrivacy: 'Leer la información de privacidad',
    finish: 'Finalizar', readonly: 'Tu perfil ya está enviado. Si hay algún error, contacta con algún matedancer.',
    hidden: 'Tu cuenta está oculta: no apareces en el ranking de nadie.',
    logout: 'Cerrar sesión', admin: 'Panel de administración',
    changePassword: 'Cambiar contraseña', newPassword: 'Nueva contraseña',
  },
  test: {
    title: 'Test de compatibilidad', needProfile: 'Antes de hacer el test tienes que crear tu perfil.',
    goProfile: 'Crear mi perfil', finish: 'Finalizar',
    done: 'Ya has hecho el test. Estas son tus respuestas.', goRanking: 'Ver mi ranking',
    draft: 'Tus respuestas se guardan en este dispositivo hasta que las envíes.',
    q1: '¿Cómo de importante es cada cosa para ti?',
    q1Help: 'Puntúa del 0 (nada) al 10 (muchísimo).',
    q1Top: '¿Cuál es la que más te importa?',
    q1TopHelp: 'Elige entre las que tienen tu nota más alta.',
    q1TopWait: 'Cuando hayas puntuado todo, aquí podrás elegir la más importante.',
    q1Comment: 'Concreta un poco',
    q1CommentHelp: 'Di qué te gusta exactamente. Por ejemplo, si has elegido deporte: «baloncesto».',
    q2: '¿Qué valoras más en una pareja o amistad?',
    q2Help: 'Toca los valores en orden, del más al menos importante. Toca uno ya elegido para quitarlo.',
    q3: '¿Cuáles son tus 2 departamentos favoritos?', q3Help: 'Elige exactamente dos.',
    q4: 'Eres una persona más…',
    q5: '¿Qué cosas no perdonarías en una relación?',
    q5Help: 'Solo lo leerán los administradores, para calcular la compatibilidad.',
    missing: (n: number[]) => `Te falta completar: ${n.map((x) => `pregunta ${x}`).join(', ')}.`,
  },
  ranking: {
    title: 'Tu ranking', needTest: 'Primero tienes que hacer el test de compatibilidad.', goTest: 'Hacer el test',
    empty: 'Todavía no hay nadie más. Vuelve cuando haya más tests hechos.',
    emptyFiltered: 'Nadie coincide con estos filtros.',
    filteredNote: 'Tu top 1 no aparece mientras haya filtros.',
    lockedName: 'Nombre oculto', lockedUntil: (d: string) => `Se desvela el ${d}`,
    gift: 'Abre tu regalo', giftHint: 'Tu top 1 te está esperando',
    provisional: 'Irá apareciendo más gente a medida que se revisen sus respuestas.',
    pending: 'Ya tenemos tu test. Un matedancer tiene que revisar tus respuestas escritas: cuando lo haga, verás aquí tu ranking y aparecerás en el de los demás.',
    position: (n: number) => `Puesto ${n}`, clear: 'Quitar filtros', filters: 'Filtros',
  },
  user: {
    compat: 'de compatibilidad', best: 'En lo que más coincidís',
    topic: (x: string) => `Los dos habéis puntuado muy alto: ${x.toLowerCase()}.`,
    value: (x: string) => `Los dos habéis puesto en primer lugar: ${x.toLowerCase()}.`,
    department: (x: string) => `Compartís departamento favorito: ${x.toLowerCase()}.`,
    trait: (x: string) => `Los dos os veis como una persona ${x.toLowerCase()}.`,
    year: 'Nacisteis el mismo año.', none: 'En casi nada. Dicen que los polos opuestos se atraen.',
  },
  reveal: { title: 'Tu top 1 es…', see: 'Ver su perfil' },
  admin: {
    title: 'Administración', users: 'Usuarios', answers: 'Respuestas', comments: 'Comentarios', event: 'Evento',
    search: 'Buscar por nombre o usuario', noProfile: 'Sin perfil', noTest: 'Sin test', notReady: 'Sin etiquetar',
    notReadyHelp: 'No aparece en los rankings hasta que etiquetes su comentario y su respuesta a la pregunta 5.',
    roleAdmin: 'Admin', roleSuper: 'Superadmin',
    hidden: 'Oculto', hide: 'Ocultar en los rankings', unhide: 'Mostrar en los rankings',
    makeAdmin: 'Hacer admin', removeAdmin: 'Quitar admin', account: 'Cuenta',
    resetPassword: 'Cambiar su contraseña', deleteAccount: 'Borrar cuenta',
    deleteTitle: '¿Borrar esta cuenta?', deleteBody: 'Se borrarán su perfil, su test y sus puntuaciones. No se puede deshacer.',
    fullRanking: 'Ranking completo', profile: 'Perfil', test: 'Test',
    answersHelp: 'Marca las etiquetas que describen cada respuesta y guarda. Si no encaja ninguna, guarda sin marcar nada.',
    pending: 'Pendientes', reviewed: 'Revisadas', nothing: 'No hay nada aquí.',
    tags: 'Etiquetas', addTag: 'Añadir etiqueta', tagEs: 'En castellano', tagVa: 'En valenciano',
    deleteTag: (x: string) => `Borrar la etiqueta «${x}»`,
    deleteTagBody: 'Se quitará de todas las respuestas y se recalcularán las puntuaciones.', delete: 'Borrar',
    commentsHelp: 'Pon una etiqueta a cada comentario. Si dos personas eligen el mismo tema y tienen la misma etiqueta, se llevan los 100 puntos de la pregunta 1.',
    newTag: 'Nueva etiqueta', createAssign: 'Crear y asignar',
    bonus: 'Puntos extra', bonusFor: (a: string, b: string) => `Puntos extra para ${a} y ${b}`,
    bonusHelp: 'Se suman a los puntos de la pareja (el máximo normal es 440). El porcentaje nunca pasa del 100 %. Pon 0 para quitarlos.',
    showing: (n: number, total: number) => `${n} de ${total}`,
    eventHelp: 'A partir de este momento cada persona podrá abrir su regalo. La hora es la de tu dispositivo.',
    eventDate: 'Fecha y hora',
  },
  privacy: {
    title: 'Privacidad',
    items: [
      ['Qué guardamos', 'Tu usuario, tu contraseña cifrada, los datos de tu perfil y tus respuestas al test.'],
      ['Para qué', 'Solo para calcular la compatibilidad entre participantes y enseñarte el ranking. No hay publicidad ni análisis de uso.'],
      ['Quién ve tu perfil', 'Cualquier persona registrada que haya hecho el test: nombre, año de nacimiento, curso, género, orientación sexual y situación. El registro está abierto a todo el mundo. Puede haber cuentas de la organización que vean el ranking sin aparecer en él.'],
      ['Quién ve tu test', 'Los administradores ven todas tus respuestas. Los demás solo ven el porcentaje y aquello en lo que más coincidís.'],
      ['Datos sensibles', 'La orientación sexual es un dato especialmente protegido. Puedes elegir «Prefiero no decirlo» y participar igual.'],
      ['Dónde', 'En Supabase, el proveedor de la base de datos. La web se sirve desde GitHub Pages.'],
      ['Tus derechos', 'Puedes pedir ver, corregir o borrar tus datos, o retirar tu consentimiento, hablando con cualquier matedancer.'],
    ] as [string, string][],
  },
  errors: {
    consent_required: 'Para crear la cuenta tienes que marcar la casilla.',
    invalid_credentials: 'El usuario o la contraseña no son correctos.',
    user_already_exists: 'Ese usuario ya existe. Elige otro.',
    weak_password: 'La contraseña es demasiado débil. Usa al menos 8 caracteres.',
    same_password: 'La nueva contraseña tiene que ser distinta de la actual.',
    invalid_username: 'El usuario no es válido. Revisa el formato.',
    over_request_rate_limit: 'Demasiados intentos seguidos. Espera unos minutos.',
    invalid_profile: 'Revisa los datos del perfil: hay alguno que falta o no es válido.',
    invalid_test: 'Revisa el test: hay alguna respuesta que falta o no es válida.',
    already_submitted: 'Ya lo habías enviado y no se puede cambiar.',
    not_found: 'No hemos encontrado este perfil.',
    forbidden: 'No tienes permiso para hacer esto.',
    too_early: 'Todavía no es la hora.',
    invalid_bonus: 'Los puntos extra tienen que estar entre 0 y 440.',
    invalid_tag: 'Rellena los dos nombres. La etiqueta no puede existir ya.',
    unknown: 'Algo ha fallado. Comprueba la conexión y vuelve a intentarlo.',
  } as Record<string, string> & { unknown: string },
}

export type Dict = typeof es
