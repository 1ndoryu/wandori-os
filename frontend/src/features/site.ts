/* Configuracion publica de marca/dominio (SITE_URL/SITE_NAME).
 * Fuente en runtime: window.__SITE__ que inyecta el backend al servir el
 * index.html (sustitucion de __SITE_URL__/__SITE_NAME__); en desarrollo sin
 * backend, VITE_SITE_URL/VITE_SITE_NAME en build-time; ultimo recurso, el
 * origen actual para la URL y el nombre temporal documentado. */

export interface SiteConfig {
  url: string;
  name: string;
}

declare global {
  interface Window {
    __SITE__?: { url?: string; name?: string };
  }
}

const URL_BUILD = import.meta.env.VITE_SITE_URL as string | undefined;
const NOMBRE_BUILD = import.meta.env.VITE_SITE_NAME as string | undefined;

export function getSiteConfig(): SiteConfig {
  const inyectado = typeof window !== 'undefined' ? window.__SITE__ : undefined;
  const cruda = inyectado?.url || URL_BUILD || (typeof window !== 'undefined' ? window.location.origin : '');
  return {
    url: cruda.replace(/\/+$/, ''),
    name: inyectado?.name || NOMBRE_BUILD || 'Wandori.OS',
  };
}

export function siteName(): string {
  return getSiteConfig().name;
}

export function siteUrl(): string {
  return getSiteConfig().url;
}

/// Canonical sin query ni fragmento: nunca filtra tokens (?token=...) a SEO.
export function canonicalUrl(entrada: string): string {
  let pathname = entrada;
  try {
    pathname = new URL(entrada).pathname;
  } catch {
    pathname = entrada.split(/[?#]/)[0] ?? entrada;
  }
  const ruta = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${siteUrl()}${ruta}`;
}

/// URL absoluta para imagenes OG/JSON-LD (relativas se resuelven con SITE_URL).
export function absoluteUrl(recurso: string): string {
  if (/^https?:\/\//i.test(recurso)) return recurso;
  if (recurso.startsWith('/')) return `${siteUrl()}${recurso}`;
  return recurso;
}

export function siteHost(): string {
  try {
    return new URL(siteUrl()).hostname;
  } catch {
    return '';
  }
}

/// Correo de contacto derivado del host configurado (sin hardcode de dominio).
export function siteMailto(): string {
  const host = siteHost();
  return host ? `mailto:contacto@${host}` : '';
}
