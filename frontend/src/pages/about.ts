/* wandori.os — About Page
 * Pagina "about me" con contenido editable desde settings.
 * [Auditoría v4 §1.2] Migrado a createEl(). */

import { SettingsService } from '../services';
import { updateMeta, setPageJsonLd } from '../features/seo/meta';
import { showProfile } from '../store';
import { createEl } from '../utils/dom';
import { tryCatch } from '../utils/result';
import { renderAboutContent } from '../features/about/about-content';

export async function renderAbout(): Promise<HTMLElement> {
  showProfile.set(true);
  updateMeta({ title: 'about', description: 'sobre wandorius — diseño web, software, musica, escritura.' });
  setPageJsonLd('about', 'sobre wandorius — diseño web, software, musica, escritura.');

  const page = createEl('div', { className: 'about-contenido' });

  const settingsResult = await tryCatch(SettingsService.getPublic());
  const settings = settingsResult.ok ? settingsResult.value : null;
  /* Mismo contenido que la ventana About; sin about configurado usa la bio
   * del aside y los párrafos por defecto (features/about/about-content). */
  renderAboutContent(page, settings?.about_content || '');

  return page;
}
