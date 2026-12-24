/* wandori.os — Textos de interfaz (ES/EN) */

import { getLocale } from './locale-store';

export const uiText = {
  es: {
    'sidebar.bio': 'Música, programación y arte. Instrumentos, proyectos y piezas en construcción.',
    'sidebar.collapseAll': 'Contraer categorías',
    'sidebar.expandAll': 'Expandir categorías',
    'sidebar.search': 'Buscar',
    'sidebar.searchPlaceholder': 'Buscar en el aside…',
    'nav.home': 'Inicio',
    'nav.about': 'Acerca de',
    'nav.market': 'Mercado',
    'nav.workInquiries': 'Trabajos y encargos',
    'cat.music': 'Música',
    'cat.programming': 'Programación',
    'cat.art': 'Arte',
    'cat.blog': 'Blog',
    'vst.all': 'Todos los VST',
    'music.all': 'Toda la música',
    'art.images': 'Imágenes',
    'common.showMore': 'Ver más',
    'common.showLess': 'Ver menos',
    'common.language': 'Idioma',
  },
  en: {
    'sidebar.bio': 'Music, programming and art. Instruments, projects and pieces in the making.',
    'sidebar.collapseAll': 'Collapse categories',
    'sidebar.expandAll': 'Expand categories',
    'sidebar.search': 'Search',
    'sidebar.searchPlaceholder': 'Search the sidebar…',
    'nav.home': 'Home',
    'nav.about': 'About',
    'nav.market': 'Market',
    'nav.workInquiries': 'Work inquiries',
    'cat.music': 'Music',
    'cat.programming': 'Programming',
    'cat.art': 'Art',
    'cat.blog': 'Blog',
    'vst.all': 'All VST',
    'music.all': 'All music',
    'art.images': 'Images',
    'common.showMore': 'Show more',
    'common.showLess': 'Show less',
    'common.language': 'Language',
  },
};

export type UiTextKey = keyof typeof uiText.es;

/** Texto del idioma activo, con fallback a español. */
export function translate(key: UiTextKey): string {
  return uiText[getLocale()][key] ?? uiText.es[key];
}
