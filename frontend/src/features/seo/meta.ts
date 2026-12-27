/* SEO Meta Tags: actualiza meta tags al navegar. Marca/dominio salen de
 * features/site (SITE_URL/SITE_NAME); canonical sin query (sin tokens). */

import { createEl } from '../../utils/dom';
import { absoluteUrl, canonicalUrl, siteName, siteUrl } from '../site';

interface MetaOptions {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  type?: string;
  robots?: string;
}

const DEFAULT_IMAGE = '/og-default.jpg';

function descripcionDefecto(): string {
  return `escritorio, blog, portfolio y proyectos de ${siteName()}`;
}

export function updateMeta(options: MetaOptions): void {
  const descripcion = options.description ?? descripcionDefecto();
  const imagen = absoluteUrl(options.image ?? DEFAULT_IMAGE);
  const canonica = canonicalUrl(options.url ?? window.location.href);
  const nombre = siteName();
  const fullTitle = options.title ? `${options.title} - ${nombre}` : nombre;

  document.title = fullTitle;
  setMeta('name', 'title', fullTitle);
  setMeta('property', 'og:title', fullTitle);
  setMeta('name', 'twitter:title', fullTitle);
  setMeta('property', 'og:site_name', nombre);

  setMeta('name', 'description', descripcion);
  setMeta('property', 'og:description', descripcion);
  setMeta('name', 'twitter:description', descripcion);

  setMeta('property', 'og:image', imagen);
  setMeta('name', 'twitter:image', imagen);

  setMeta('property', 'og:url', canonica);
  setMeta('name', 'twitter:url', canonica);

  setMeta('property', 'og:type', options.type ?? 'website');
  setMeta('name', 'twitter:card', 'summary_large_image');
  if (options.robots) setMeta('name', 'robots', options.robots);

  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = createEl('link', { rel: 'canonical' });
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonica);
}

function setMeta(attr: string, key: string, value: string): void {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = createEl('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

export function updateArticleMeta(article: {
  title: string;
  excerpt?: string;
  cover_image?: string;
  slug: string;
}): void {
  updateMeta({
    title: article.title,
    description: article.excerpt || descripcionDefecto(),
    image: article.cover_image || DEFAULT_IMAGE,
    url: `/article/${article.slug}`,
    type: 'article',
  });
}

function setJsonLd(data: Record<string, unknown>): void {
  removeJsonLd();
  const script = createEl('script', { type: 'application/ld+json' });
  script.textContent = JSON.stringify(data);
  document.head.appendChild(script);
}

const REDES = [
  'https://instagram.com/wandorius',
  'https://facebook.com/wandorius',
  'https://threads.net/wandorius',
  'https://youtube.com/@wandorius',
  'https://open.spotify.com/user/wandorius',
  'https://github.com/1ndoryu',
];

/* Fichas de los 4 VST web: nombre visible y descripcion corta para SoftwareApplication. */
const VST: Record<string, { nombre: string; descripcion: string }> = {
  replica: { nombre: 'Réplica', descripcion: 'Sintetizador aditivo de Wandorius' },
  gramo: { nombre: 'Gramo', descripcion: 'Granulador de Wandorius' },
  separador: { nombre: 'Separador', descripcion: 'Separador de pistas de Wandorius' },
  pulso: { nombre: 'Pulso', descripcion: 'Secuenciador y sampler de Wandorius' },
};

export function setSiteJsonLd(): void {
  const nombre = siteName();
  const url = siteUrl();
  setJsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${url}/#website`,
        name: nombre,
        url: `${url}/`,
        description: descripcionDefecto(),
        inLanguage: 'es',
        publisher: { '@id': `${url}/#organization` },
      },
      {
        '@type': 'Organization',
        '@id': `${url}/#organization`,
        name: nombre,
        url: `${url}/`,
        sameAs: REDES,
      },
    ],
  });
}

/** Ficha SoftwareApplication de un VST web (`/replica`, `/gramo`, `/separador`, `/pulso`).
 *  Ignora cualquier otro id sin tocar el JSON-LD que haya puesto la pagina. */
export function setVstJsonLd(id: string): void {
  const vst = VST[id];
  if (!vst) return;
  setJsonLd({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: vst.nombre,
    description: vst.descripcion,
    url: canonicalUrl(`/${id}`),
    applicationCategory: 'MusicApplication',
    operatingSystem: 'Windows',
    isPartOf: { '@type': 'WebSite', name: siteName(), url: `${siteUrl()}/` },
  });
}

export function setArticleJsonLd(article: {
  title: string;
  excerpt?: string;
  cover_image?: string;
  slug: string;
  published_at?: string | null;
  created_at: string;
}): void {
  const nombre = siteName();
  const url = canonicalUrl(`/article/${article.slug}`);
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.title,
    description: article.excerpt || descripcionDefecto(),
    url,
    datePublished: article.published_at || article.created_at,
    author: { '@type': 'Person', name: nombre },
    publisher: { '@type': 'Person', name: nombre },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  };
  if (article.cover_image) data.image = absoluteUrl(article.cover_image);
  setJsonLd(data);
}

export function setPageJsonLd(title: string, description: string): void {
  setJsonLd({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    url: canonicalUrl(window.location.href),
    isPartOf: {
      '@type': 'WebSite',
      name: siteName(),
      url: siteUrl(),
    },
  });
}

export function removeJsonLd(): void {
  document.querySelectorAll('script[type="application/ld+json"]').forEach(el => el.remove());
}

export function resetMeta(): void {
  updateMeta({ robots: 'index, follow' });
  removeJsonLd();
}
