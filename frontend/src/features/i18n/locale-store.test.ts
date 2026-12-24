import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getLocale, localeStore, setLocale } from './locale-store';
import { translate } from './dictionary';

beforeEach(() => {
  localStorage.clear();
  localeStore.set('es', 'init');
  document.documentElement.lang = 'es';
});

describe('locale store', () => {
  it('aplica el idioma guardado al cargar el módulo', async () => {
    localStorage.setItem('wandorius:idioma', 'en');
    vi.resetModules();
    const modulo = await import('./locale-store');
    expect(modulo.getLocale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('por defecto es español si el navegador no empieza por en', async () => {
    localStorage.clear();
    const idiomaOriginal = navigator.language;
    Object.defineProperty(navigator, 'language', { value: 'fr-FR', configurable: true });
    try {
      vi.resetModules();
      const modulo = await import('./locale-store');
      expect(modulo.getLocale()).toBe('es');
      expect(document.documentElement.lang).toBe('es');
    } finally {
      Object.defineProperty(navigator, 'language', { value: idiomaOriginal, configurable: true });
      vi.resetModules();
    }
  });

  it('setLocale persiste en localStorage y cambia el idioma del documento', () => {
    setLocale('en');
    expect(getLocale()).toBe('en');
    expect(localeStore.get()).toBe('en');
    expect(localStorage.getItem('wandorius:idioma')).toBe('en');
    expect(document.documentElement.lang).toBe('en');

    setLocale('es');
    expect(getLocale()).toBe('es');
    expect(localStorage.getItem('wandorius:idioma')).toBe('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('translate devuelve el texto según el idioma activo', () => {
    expect(translate('nav.home')).toBe('Inicio');
    expect(translate('sidebar.bio')).toBe(
      'Música, programación y arte. Instrumentos, proyectos y piezas en construcción.',
    );
    setLocale('en');
    expect(translate('nav.home')).toBe('Home');
    expect(translate('common.language')).toBe('Language');
  });
});
