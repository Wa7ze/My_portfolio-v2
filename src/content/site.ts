/**
 * Site-level metadata. The static copies live in index.html / 404.html (so crawlers see them
 * without JS); this module is the typed reference used by scripts and the app.
 */
export const site = {
  url: 'https://mazenportfolio.netlify.app/',
  /** Site name (user decision 2026-11-28; no em dash): og:site_name, manifest, JSON-LD WebSite. */
  name: "Mazen's Life of a Request",
  /** Tab title + Google headline: name and role first (user decision 2026-12-05). Arabic swaps it at runtime. */
  title: 'Mazen Matran | Software Engineer · Life of a Request',
  /** Arabic tab title: reuses the header brand «حياة طلب» word for word. */
  titleAr: 'مازن: حياة طلب',
  description: 'Mazen Matran | Software Engineer building with Flutter, Python, and AI.',
  ogTitle: 'Mazen Matran | Software Engineer',
  ogDescription: 'Building innovative solutions with Flutter, Python, and AI.',
  ogImage: 'https://mazenportfolio.netlify.app/og-image.png',
  /** Google Analytics 4 Measurement ID (G-…). Empty = analytics and the consent banner are off. */
  gaMeasurementId: 'G-C3H2QW901C',
  themeColor: '#0B1426',
} as const;
