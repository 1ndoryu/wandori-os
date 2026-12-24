import { afterEach, describe, expect, it } from 'vitest';
import { absoluteUrl, canonicalUrl, getSiteConfig, siteMailto } from './site';

describe('site (SITE_URL/SITE_NAME en runtime)', () => {
  afterEach(() => {
    delete window.__SITE__;
  });

  it('lee la marca y el dominio inyectados por el backend', () => {
    window.__SITE__ = { url: 'https://ejemplo.test/', name: 'MarcaTest' };
    expect(getSiteConfig()).toEqual({ url: 'https://ejemplo.test', name: 'MarcaTest' });
  });

  it('canonical sin query: el token de verify-email no se filtra', () => {
    window.__SITE__ = { url: 'https://ejemplo.test', name: 'MarcaTest' };
    expect(canonicalUrl('https://ejemplo.test/verify-email?token=secreto')).toBe('https://ejemplo.test/verify-email');
    expect(canonicalUrl('/article/mi-post#seccion')).toBe('https://ejemplo.test/article/mi-post');
  });

  it('imagenes relativas se hacen absolutas con SITE_URL', () => {
    window.__SITE__ = { url: 'https://ejemplo.test', name: 'MarcaTest' };
    expect(absoluteUrl('/og-default.jpg')).toBe('https://ejemplo.test/og-default.jpg');
    expect(absoluteUrl('https://cdn.test/x.jpg')).toBe('https://cdn.test/x.jpg');
    expect(siteMailto()).toBe('mailto:contacto@ejemplo.test');
  });
});
