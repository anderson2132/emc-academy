/* =========================================================
   EMC Academy — Datos del portal (prototipo)
   En la versión final estos datos vendrán de la API.
   Los textos marcados como BORRADOR deben ser validados.
========================================================= */

/* URL de la ficha de un curso (relativa: se le antepone data-root).
   El servidor de www.emcacademy.pe entrega /cursos/<slug> con título, descripción y vista previa
   para Google y redes; en copias estáticas (GitHub Pages, servidor local) se usa programa.html?c=. */
const CLEAN_COURSE_URLS = /(^|\.)emcacademy\.pe$|\.azurecontainerapps\.io$/.test(location.hostname) || location.port === '3000';
const courseUrl = slug => CLEAN_COURSE_URLS ? `cursos/${encodeURIComponent(slug)}` : `programa.html?c=${encodeURIComponent(slug)}`;

const CONFIG = {
  brand: 'EMC Academy',
  // POR CONFIRMAR: contacto tomado de EMC INNOVATE
  whatsapp: '51983859873',
  whatsappLabel: '+51 983 859 873',
  email: 'contacto@emcinnovate.com',
  location: 'Perú · Clases 100% online en vivo',
  // Horario de atención (POR CONFIRMAR): null = no se muestra.
  hours: null,
  // WhatsApp por público: cada opción abre el chat con un mensaje distinto para saber de dónde viene la consulta.
  whatsappAudiences: [
    { id: 'adultos', label: 'Cursos para jóvenes y adultos', icon: 'fa-solid fa-laptop-code', text: 'Hola, quiero información sobre los cursos para jóvenes y adultos de EMC Academy.' },
    { id: 'kids', label: 'Kids & Teens (para mi hijo/a)', icon: 'fa-solid fa-rocket', text: 'Hola, quiero información sobre Kids & Teens para mi hijo/a.' }
  ],
  social: {
    facebook: '#',
    instagram: '#',
    tiktok: '#',
    linkedin: '#'
  }
};

/* Formato por defecto de los cursos; un curso puede cambiarlo con `format` (null = por confirmar). */
const COURSE_FORMAT = {
  currency: 'S/',
  totalHours: 32,
  sessions: 16,
  sessionHours: 2,
  perWeek: 2,
  weeks: 8,
  modality: 'Online en vivo (Zoom)',
  recordingsMonths: 6,
  paymentDays: 7
};

/*
 * Precios por curso (soles). regular = precio de lista (si hay descuento); price = lo que se paga.
 * discountLabel = % de descuento a mostrar tal cual (si no, se calcula y redondea).
 * plans = facilidades: { n, amount } = n cuotas; { deposit, n, amount } = reserva + n cuotas.
 * Cada facilidad debe sumar exactamente `price` (lo verifica main.js en consola).
 */
const PRICING = {
  python:             { regular: 550, price: 420, discountLabel: '23.64', plans: [{ n: 2, amount: 210 }] },
  'fundamento-de-ia': { regular: 549, price: 420, discountLabel: '23', plans: [{ n: 2, amount: 210 }] },
  ciberseguridad:     { price: 650 },
  'coding-explorers': { regular: 600, price: 480, plans: [{ n: 2, amount: 240 }, { deposit: 100, n: 2, amount: 190 }] },
  'game-creators':    { regular: 600, price: 480, plans: [{ n: 2, amount: 240 }, { deposit: 100, n: 2, amount: 190 }] },
  'young-developers': { regular: 650, price: 500, plans: [{ n: 2, amount: 250 }, { deposit: 100, n: 2, amount: 200 }] }
};

const AREAS = {
  programacion: { label: 'Programación', icon: 'fa-solid fa-code' },
  ia: { label: 'Inteligencia Artificial', icon: 'fa-solid fa-brain' },
  ciberseguridad: { label: 'Ciberseguridad', icon: 'fa-solid fa-shield-halved' },
  kids: { label: 'Kids & Teens', icon: 'fa-solid fa-rocket' }
};

/* BORRADOR: resúmenes, objetivos y temarios son referenciales */
/*
 * RESPALDO: los cursos reales se editan en el campus (Cursos del portal) y la página los
 * trae de la API con catalog.js. Esta lista solo se usa si la API no responde
 * (p. ej. la copia en GitHub Pages).
 */
const COURSES = [
  {
    slug: 'python',
    format: { totalHours: 60, duration: '2.5 meses', sessions: null, sessionHours: null, perWeek: null },
    name: 'Programación con Python Aplicado a la Inteligencia Artificial',
    line: 'programas',
    area: 'programacion',
    icon: 'fa-brands fa-python',
    tag: 'Programación',
    summary: 'Aprende a programar desde cero con el lenguaje más usado en datos, automatización e inteligencia artificial.',
    objective: 'Que el participante escriba programas en Python para resolver problemas reales y automatizar tareas.',
    audience: 'Estudiantes, profesionales y personas que quieren iniciarse en la programación.',
    requirements: ['Computadora con conexión a internet', 'No se requiere experiencia previa'],
    syllabus: [
      'Fundamentos: variables, tipos de datos y operadores',
      'Estructuras de control y funciones',
      'Listas, diccionarios y manejo de archivos',
      'Programación orientada a objetos',
      'Librerías y automatización de tareas',
      'Proyecto final'
    ]
  },
  {
    slug: 'fundamento-de-ia',
    name: 'IA Generativa y Agentes Inteligentes',
    format: { totalHours: 32, duration: null, sessions: 11, sessionHours: null, perWeek: null },
    line: 'programas',
    area: 'ia',
    icon: 'fa-solid fa-brain',
    tag: 'Inteligencia Artificial',
    summary: 'Comprende cómo funciona la inteligencia artificial y aplícala de forma práctica y responsable en tu trabajo.',
    objective: 'Que el participante entienda los conceptos clave de la IA y use herramientas de IA generativa en casos reales.',
    audience: 'Profesionales, emprendedores y estudiantes interesados en la IA.',
    requirements: ['Computadora con conexión a internet', 'No se requiere saber programar'],
    syllabus: [
      'Qué es la IA: conceptos e historia',
      'Machine learning en términos simples',
      'IA generativa y prompts efectivos',
      'Herramientas de IA para productividad',
      'Ética, riesgos y uso responsable',
      'Proyecto final'
    ]
  },
  {
    slug: 'ciberseguridad',
    name: 'Ciberseguridad',
    line: 'programas',
    area: 'ciberseguridad',
    icon: 'fa-solid fa-shield-halved',
    tag: 'Ciberseguridad',
    summary: 'Conoce las amenazas más comunes y aprende a proteger personas, equipos y organizaciones.',
    objective: 'Que el participante identifique riesgos y aplique buenas prácticas de seguridad de la información.',
    audience: 'Estudiantes y profesionales de TI o de cualquier área que manejen información.',
    requirements: ['Computadora con conexión a internet', 'Conocimientos básicos de informática'],
    syllabus: [
      'Fundamentos de la seguridad de la información',
      'Amenazas: malware, phishing e ingeniería social',
      'Seguridad en redes y contraseñas',
      'Protección de equipos y datos',
      'Respuesta ante incidentes',
      'Proyecto final'
    ]
  },
  {
    slug: 'coding-explorers',
    name: 'Coding Explorers',
    line: 'kids',
    area: 'kids',
    level: 1,
    tool: 'Scratch',
    icon: 'fa-solid fa-puzzle-piece',
    tag: 'Kids & Teens · Nivel 1',
    summary: 'El primer paso en la programación: crea animaciones, historias y juegos con bloques en Scratch.',
    objective: 'Que el estudiante desarrolle pensamiento lógico y creatividad programando sus propios proyectos.',
    audience: 'Niños y niñas que se inician en la programación.',
    requirements: ['Computadora con conexión a internet', 'Autorización del apoderado', 'No requiere experiencia previa'],
    syllabus: [
      'Conociendo Scratch: escenario y objetos',
      'Movimiento, apariencia y sonido',
      'Eventos y bucles',
      'Condicionales y variables',
      'Creando mi primer videojuego',
      'Proyecto final'
    ]
  },
  {
    slug: 'game-creators',
    name: 'Game Creators',
    line: 'kids',
    area: 'kids',
    level: 2,
    tool: 'GDevelop',
    icon: 'fa-solid fa-gamepad',
    tag: 'Kids & Teens · Nivel 2',
    summary: 'Diseña y publica tus propios videojuegos 2D con GDevelop, sin necesidad de escribir código complejo.',
    objective: 'Que el estudiante diseñe videojuegos completos aplicando lógica de eventos, física y diseño de niveles.',
    audience: 'Niños y adolescentes que completaron el nivel 1 o tienen nociones de programación.',
    requirements: ['Computadora con conexión a internet', 'Autorización del apoderado', 'Recomendado: nivel 1'],
    syllabus: [
      'Introducción a GDevelop',
      'Objetos, escenas y comportamientos',
      'Eventos y lógica del juego',
      'Física, colisiones y puntajes',
      'Diseño de niveles y sonido',
      'Proyecto final: mi videojuego'
    ]
  },
  {
    slug: 'young-developers',
    name: 'Young Developers',
    line: 'kids',
    area: 'kids',
    level: 3,
    tool: 'Python + Pygame',
    icon: 'fa-solid fa-rocket',
    tag: 'Kids & Teens · Nivel 3',
    summary: 'Da el salto a la programación real: aprende Python y crea videojuegos con Pygame.',
    objective: 'Que el estudiante programe en Python y construya un videojuego funcional con Pygame.',
    audience: 'Adolescentes que completaron el nivel 2 o tienen bases de programación.',
    requirements: ['Computadora con conexión a internet', 'Autorización del apoderado', 'Recomendado: nivel 2'],
    syllabus: [
      'Python básico: variables y condiciones',
      'Bucles y funciones',
      'Introducción a Pygame',
      'Sprites, movimiento y colisiones',
      'Puntajes, niveles y sonido',
      'Proyecto final: videojuego en Python'
    ]
  }
];

/* Próximos inicios (respaldo): las fechas reales vienen de los grupos del campus (catalog.js). */
const UPCOMING = COURSES.map(c => ({ slug: c.slug, date: null, schedule: null }));

/* Docentes: pendientes de confirmar (nombre, foto y perfil) */
const TEACHERS = [
  { name: 'Docente por confirmar', role: 'Programación y Python', bio: 'Perfil en preparación.', photo: null },
  { name: 'Docente por confirmar', role: 'Inteligencia Artificial', bio: 'Perfil en preparación.', photo: null },
  { name: 'Docente por confirmar', role: 'Ciberseguridad', bio: 'Perfil en preparación.', photo: null },
  { name: 'Docente por confirmar', role: 'Kids & Teens', bio: 'Perfil en preparación.', photo: null }
];

const FAQ = [
  {
    q: '¿Cómo son las clases?',
    a: 'Son 100% online y en vivo por Zoom. Ciberseguridad y los niveles Kids & Teens tienen 16 clases de 2 horas, dos veces por semana (32 horas en 8 semanas). Programación con Python Aplicado a la Inteligencia Artificial dura 60 horas en 2.5 meses, e IA Generativa y Agentes Inteligentes tiene 32 horas en 11 sesiones.'
  },
  {
    q: '¿Cuánto cuesta cada curso?',
    a: 'Programación con Python Aplicado a la Inteligencia Artificial cuesta S/ 420 (antes S/ 550), al contado o en 2 cuotas de S/ 210. IA Generativa y Agentes Inteligentes cuesta S/ 420 (antes S/ 549), al contado o en 2 cuotas de S/ 210. Ciberseguridad cuesta S/ 650 en un solo pago. Los cursos Kids & Teens tienen precio especial: Coding Explorers y Game Creators S/ 480 (antes S/ 600) y Young Developers S/ 500 (antes S/ 650), en pago completo, en 2 cuotas o con una reserva de S/ 100 más 2 cuotas.'
  },
  {
    q: '¿Cómo me inscribo?',
    a: 'Escríbenos por WhatsApp indicando el curso que te interesa. Nuestro equipo te matricula y te ayuda a crear tu cuenta en el Campus Virtual (con Google, Microsoft o tu correo), donde verás tus clases y grabaciones.'
  },
  {
    q: '¿Cómo y cuándo pago?',
    a: 'Una vez confirmada tu matrícula, envía tu comprobante (Yape, Plin o transferencia) por WhatsApp. En pago completo tienes hasta 7 días desde el inicio del curso. Si eliges cuotas o reserva, nuestro equipo te indica las fechas de cada pago.'
  },
  {
    q: '¿Y si no puedo asistir a una clase?',
    a: 'Todas las clases se graban. Tendrás acceso a las grabaciones y materiales en el Campus Virtual hasta 6 meses después de terminar el curso.'
  },
  {
    q: '¿Cómo inscribo a mi hijo o hija en Kids & Teens?',
    a: 'Escríbenos por WhatsApp y nuestro equipo lo matricula. Como apoderado, crea tu cuenta en el Campus Virtual y registra a tu hijo o hija (o autoriza su cuenta); desde ahí verás sus horarios, pagos y avances.'
  }
];
