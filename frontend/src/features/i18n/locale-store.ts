/* wandori.os — Idioma de la interfaz (ES/EN)
 * Store mínimo con persistencia en localStorage. */

import { createStore } from '../../store';

export type Locale = 'es' | 'en';

const LOCALE_KEY = 'wandorius:idioma';

/** Idioma inicial: el guardado; si no, 'en' si el navegador empieza por 'en' y 'es' en otro caso. */
function localeInicial(): Locale {
  const guardado = typeof localStorage !== 'undefined' ? localStorage.getItem(LOCALE_KEY) : null;
  if (guardado === 'es' || guardado === 'en') return guardado;
  const idioma = typeof navigator !== 'undefined' ? navigator.language : '';
  return idioma.startsWith('en') ? 'en' : 'es';
}

export const localeStore = createStore<Locale>(localeInicial());

export function getLocale(): Locale {
  return localeStore.get();
}

export function setLocale(locale: Locale): void {
  localStorage.setItem(LOCALE_KEY, locale);
  localeStore.set(locale, 'user');
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
}

if (typeof document !== 'undefined') document.documentElement.lang = localeStore.get();
