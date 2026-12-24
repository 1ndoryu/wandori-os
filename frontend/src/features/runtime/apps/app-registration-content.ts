/* Registro de apps de contenido y utilidades (About, Papelera, Propiedades). */

import { FileUser, Info, Trash2 } from 'lucide';
import { createEl } from '../../../utils/dom';
import { AppRegistry } from './app-registry';
import { createPathDeepLink } from '../session/deep-links';
import { dispatchEvent } from '../../analytics/dispatcher';
import type { MountedView, RenderContext } from '../../../core/lifecycle';
import { SettingsService } from '../../../services';
import { appendSanitizedHtml } from '../../../utils/sanitize-html';
import { createTrashPreview } from '../../desktop/apps/trash/trash-preview';
import { createPropertiesPreview } from '../../desktop/apps/properties/properties-preview';

async function loadAboutContent(container: HTMLElement, ctx: RenderContext): Promise<void> {
  try {
    if (ctx.signal.aborted) return;
    const settings = await SettingsService.getPublic();
    if (ctx.signal.aborted) return;
    const content = settings.about_content || '';
    if (content) appendSanitizedHtml(container, content);
    else container.appendChild(createEl('p', { textContent: 'Contenido about no configurado.' }));
  } catch {
    container.appendChild(createEl('p', { textContent: 'Error al cargar contenido about.' }));
  }
}

function renderAboutApp(ctx: RenderContext): MountedView {
  dispatchEvent({ type: 'app_opened', appId: 'about' });
  const container = createEl('article', { className: 'desktop-about' });
  void loadAboutContent(container, ctx);
  return {
    element: container,
    destroy: () => { dispatchEvent({ type: 'app_closed', appId: 'about' }); },
  };
}

function registerAboutApp(): void {
  /* === About === */
  AppRegistry.register({
    id: 'about',
    title: 'About',
    icon: FileUser,
    iconType: 'document',
    singleton: true,
    requires: 'public',
    routePatterns: ['/about'],
    deepLink: createPathDeepLink('/about'),
    layout: 'full-bleed',
    render: (ctx: RenderContext): MountedView => renderAboutApp(ctx),
  });
}

function registerTrashApp(): void {
  /* === Trash === */
  AppRegistry.register({
    id: 'trash',
    title: 'Papelera',
    icon: Trash2,
    iconType: 'application',
    singleton: true,
    requires: 'public',
    toolbar: [
      { label: 'Archivo', items: ['trash:restore-all', '---', 'trash:empty'] },
    ],
    render: (_ctx: RenderContext): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'trash' });
      const content = createTrashPreview();
      return {
        element: content,
        destroy: () => { dispatchEvent({ type: 'app_closed', appId: 'trash' }); },
      };
    },
  });
}

function registerPropertiesApp(): void {
  /* === Properties === */
  AppRegistry.register({
    id: 'properties',
    title: 'Propiedades',
    icon: Info,
    iconType: 'document',
    singleton: false,
    requires: 'public',
    layout: 'padded',
    render: (ctx: RenderContext): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'properties' });
      return {
        element: createPropertiesPreview(ctx.params?.nodeId),
        destroy: () => { dispatchEvent({ type: 'app_closed', appId: 'properties' }); },
      };
    },
  });
}

export function registerContentApps(): void {
  registerAboutApp();
  registerTrashApp();
  registerPropertiesApp();
}
