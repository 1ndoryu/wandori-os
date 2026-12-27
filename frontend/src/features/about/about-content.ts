/* wandori.os — Contenido de About compartido
 * Una sola fuente para el about editable (settings.about_content) y el texto
 * del aside: el primer bloque del about alimenta la bio del aside y, sin about
 * configurado, la ventana About muestra la bio del aside como texto base. */

import { createEl } from '../../utils/dom';
import { appendSanitizedHtml } from '../../utils/sanitize-html';
import { translate } from '../i18n/dictionary';

/** Bio por defecto del aside (i18n). */
export function defaultSidebarBio(): string {
  return translate('sidebar.bio');
}

/** Primer bloque visible del HTML de About en texto plano; vacío si no hay. */
export function aboutLeadText(html: string): string {
  const source = (html || '').trim();
  if (!source) return '';
  const doc = new DOMParser().parseFromString(source, 'text/html');
  const firstBlock = Array.from(doc.body.children)
    .map((node) => (node.textContent || '').replace(/\s+/g, ' ').trim())
    .find((text) => text.length > 0);
  return firstBlock || (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

/** Texto del aside: primer bloque del about configurado o bio por defecto. */
export function sidebarBioText(aboutContent: string): string {
  return aboutLeadText(aboutContent) || defaultSidebarBio();
}

/** Párrafos por defecto de About cuando no hay about_content configurado. */
export function defaultAboutParagraphs(): string[] {
  return [
    defaultSidebarBio(),
    'soy wandorius. hago cosas con codigo y con palabras, aunque a veces no se cual de las dos es mas dificil.',
    'me interesan los espacios entre las cosas: el silencio entre dos notas, el espacio en blanco entre dos lineas de codigo, el momento exacto en que una idea deja de ser tuya y empieza a ser de todos.',
    'diseño web, software, musica, escritura. no me gusta definirme pero si tuviera que elegir una palabra seria: curioso.',
  ];
}

/** Pinta el contenido About (HTML saneado) o los párrafos por defecto. */
export function renderAboutContent(container: HTMLElement, aboutContent: string): void {
  if ((aboutContent || '').trim()) {
    appendSanitizedHtml(container, aboutContent);
    return;
  }
  for (const paragraph of defaultAboutParagraphs()) {
    container.appendChild(createEl('p', { textContent: paragraph }));
  }
}
