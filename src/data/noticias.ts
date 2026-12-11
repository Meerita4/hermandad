// =====================================================================
//  NOTICIAS DE LA HERMANDAD
//
//  Para añadir una noticia nueva:
//    1. Copia uno de los bloques { ... } de abajo y pégalo al principio de la lista.
//    2. Cambia sus datos (slug, título, fechas, imagen y resumen).
//    3. Crea su página en src/pages/noticias/<slug>.astro (copia una existente).
//    4. Sube la foto (JPEG) a public/images/ y ejecuta  npm run imagenes
//       para crear sus versiones ligeras (WebP). Si no lo haces, se usa la JPEG.
//
//  Se ordenan solas por "fechaOrden" (la más reciente primero).
//  La página de inicio muestra las más recientes y /noticias muestra todas.
// =====================================================================

export interface Noticia {
  /** Nombre del archivo de la página: src/pages/noticias/<slug>.astro */
  slug: string;
  titulo: string;
  /** Fecha tal y como se muestra en la tarjeta (texto libre) */
  fecha: string;
  /** Fecha para ordenar, en formato AAAA-MM-DD */
  fechaOrden: string;
  /** Ruta de la imagen dentro de public/, p. ej. /images/cartel.jpeg */
  imagen: string;
  /** Descripción de la imagen (accesibilidad y SEO) */
  alt: string;
  /** Texto corto que aparece en la tarjeta */
  resumen: string;
  /** Opcional: qué parte de la imagen se ve, p. ej. 'center 5%' */
  posicionImagen?: string;
}

const noticias: Noticia[] = [
  {
    slug: 'zambomba-navidena',
    titulo: 'Zambombá Navideña',
    fecha: '11 de diciembre de 2026',
    fechaOrden: '2026-12-11',
    imagen: '/images/zambomba.jpeg',
    alt: 'Cartel de la Zambombá Navideña de la Hermandad de Santa Ángela',
    resumen: 'Sábado 12 de diciembre, desde las 13:00 horas, en el Antiguo Patio «La Parra»: actuaciones en directo, ofertas en la barra y degustación gratuita de pestiños a las 18:00 h.',
  },
  {
    slug: 'i-aniversario-hermandad',
    titulo: 'I Aniversario de la Hermandad',
    fecha: '23 de noviembre de 2026',
    fechaOrden: '2026-11-23',
    imagen: '/images/aniversario.jpeg',
    alt: 'El paso del Señor por las calles de la Dehesilla',
    resumen: 'Nuestra corporación celebra su primer aniversario como Hermandad de Penitencia, con la mirada puesta en nuestro próximo Miércoles Santo.',
    posicionImagen: 'center 40%',
  },
  {
    slug: 'iguala-y-ensayos-costaleros',
    titulo: 'Igualá y Ensayos de Costaleros',
    fecha: '2 de diciembre de 2026',
    fechaOrden: '2026-12-02',
    imagen: '/images/iguala.jpeg',
    alt: 'Cartel de la Igualá y Ensayos de costaleros',
    resumen: 'Calendario de la Igualá y los ensayos de la cuadrilla de costaleros del Santísimo Cristo del Amor y Humildad ante Caifás para el Miércoles Santo 2027.',
    posicionImagen: 'center 25%',
  },
  {
    slug: 'adquisicion-de-tunicas',
    titulo: 'Adquisición de Túnicas',
    fecha: '2 de diciembre de 2026',
    fechaOrden: '2026-12-02',
    imagen: '/images/tunicas.jpeg',
    alt: 'Cartel de Adquisición de Túnicas',
    resumen: 'Ya puedes encargar tu túnica a medida para adultos, niños y monaguillos. Consulta los horarios de atención en la Parroquia y la Casa de Hermandad.',
    posicionImagen: 'center 8%',
  },
  {
    slug: 'cabildo-elecciones',
    titulo: 'Cabildo General Extraordinario de Elecciones',
    fecha: '28 de abril de 2026',
    fechaOrden: '2026-04-28',
    imagen: '/images/elecciones.jpeg',
    alt: 'Cabildo General Extraordinario',
    resumen: 'Convocatoria de Cabildo General Extraordinario de Elecciones el 29 de mayo. Candidatura a Hermano Mayor: N.H.D. Jaime Buzón Ibáñez.',
  },
  {
    slug: 'papeletas-de-sitio',
    titulo: 'Reparto de Papeletas de Sitio',
    fecha: '9 de marzo de 2026',
    fechaOrden: '2026-03-09',
    imagen: '/images/papeletas.jpeg',
    alt: 'Reparto de Papeletas de Sitio',
    resumen: 'Comienza el reparto de papeletas de sitio para la Estación de Penitencia. Infórmate de los requisitos y horarios.',
  },
  {
    slug: 'cartel-ego-sum-lux-mundi',
    titulo: 'Cartel Ego Sum Lux Mundi 2026',
    fecha: '8 de marzo de 2026',
    fechaOrden: '2026-03-08',
    imagen: '/images/cartel.jpeg',
    alt: 'Cartel Ego Sum Lux Mundi 2026',
    resumen: 'Presentamos el cartel «Ego Sum Lux Mundi» que anunciará los cultos y la Estación de Penitencia del presente año 2026.',
    posicionImagen: 'center 5%',
  },
  {
    slug: 'noticia-ejemplo-1',
    titulo: 'Cabildo General Extraordinario',
    fecha: '20 de febrero de 2026',
    fechaOrden: '2026-02-20',
    imagen: '/images/CabildoGeneral.jpeg',
    alt: 'Cabildo General Extraordinario',
    resumen: 'Contenido de ejemplo para otra noticia. Puedes duplicar estas tarjetas para añadir más noticias.',
  },
  {
    slug: 'noticia-ejemplo-2',
    titulo: 'Solemne Triduo',
    fecha: '18, 19 y 20 de febrero de 2026',
    fechaOrden: '2026-02-18',
    imagen: '/images/triduo.jpeg',
    alt: 'Solemne Triduo',
    resumen: 'Solemne Triduo en honor a nuestros Sagrados Titulares en la Parroquia de Santa Ángela y San Antonio Abad.',
  },
  {
    slug: 'decreto-hermandad',
    titulo: 'Decreto de Hermandad',
    fecha: '23 de noviembre de 2025',
    fechaOrden: '2025-11-23',
    imagen: '/images/decreto.jpeg',
    alt: 'Decreto',
    resumen: 'Elevación a Hermandad de Penitencia',
  },
];

/** Todas las noticias, de la más reciente a la más antigua. */
export const noticiasOrdenadas = [...noticias].sort((a, b) => b.fechaOrden.localeCompare(a.fechaOrden));

/** Cuántas noticias se muestran en la página de inicio. */
export const NOTICIAS_EN_INICIO = 3;
