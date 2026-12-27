/* wandori.os — Registro de apps administrativas
 * [018A-41] Separado del catálogo público para que cada módulo de registro
 * tenga una responsabilidad acotada. Este archivo solo declara apps y delega
 * el contenido a sus vistas lazy; el shell sigue siendo el único chrome. */

import { BarChart3, FileText, FolderCode, Settings, ShieldUser, ShoppingBag, FolderOpen } from 'lucide';
import { AppRegistry } from './app-registry';
import { createPathDeepLink } from '../session/deep-links';
import { dispatchEvent } from '../../analytics/dispatcher';
import type { MountedView, RenderContext } from '../../../core/lifecycle';

/* === Settings ===
 * [297A-29] Panel de control: cada usuario autenticado personaliza su OS
 * (fondo/fuente/escala) y hereda el default del admin; el botón de guardar
 * default global solo aparece con capacidad admin. */
type AdminPageModule = typeof import('../../../pages/admin/admin');

function renderAdminApp(module: AdminPageModule): MountedView {
  dispatchEvent({ type: 'app_opened', appId: 'admin' });
  const view = module.createAdminWindowView();
  return {
    element: view.element,
    actions: view.actions,
    destroy: () => {
      view.destroy();
      dispatchEvent({ type: 'app_closed', appId: 'admin' });
    },
  };
}

AppRegistry.registerLazy({
  id: 'settings',
  title: 'Configuración',
  icon: Settings,
  iconType: 'application',
  singleton: true,
  requires: 'authenticated',
  layout: 'padded',
  estilo: 'vst',
  load: () => import('../../settings/settings-panel').then(m => ({
    render: (_ctx: RenderContext): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'settings' });
      const view = m.createSettingsPanel();
      return {
        element: view.element,
        destroy: () => { view.destroy?.(); dispatchEvent({ type: 'app_closed', appId: 'settings' }); },
      };
    },
  })),
});

/* === Estadísticas === */
AppRegistry.registerLazy({
  id: 'analytics',
  title: 'Estadísticas',
  icon: BarChart3,
  iconType: 'application',
  singleton: true,
  requires: 'admin',
  routePatterns: ['/analytics'],
  deepLink: createPathDeepLink('/analytics'),
  layout: 'padded',
  estilo: 'vst',
  load: () => import('../../analytics/analytics-panel').then(m => ({
    render: (ctx: RenderContext): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'analytics' });
      const view = m.createAnalyticsPanel(ctx.signal);
      return {
        element: view.element,
        actions: view.actions,
        destroy: () => { view.destroy(); dispatchEvent({ type: 'app_closed', appId: 'analytics' }); },
      };
    },
  })),
});

/* === Admin === */
AppRegistry.registerLazy({
  id: 'admin',
  title: 'Admin',
  icon: ShieldUser,
  iconType: 'application',
  singleton: true,
  requires: 'admin',
  layout: 'padded',
  estilo: 'vst',
  /* [018A-26] Admin es una aplicación interna del OS: no conserva una ruta
   * pública paralela. El shell la abre por AppRegistry y aplica la capacidad
   * admin en la frontera de openAppWindow. */
  load: () => import('../../../pages/admin/admin').then(m => ({
    render: (): MountedView => renderAdminApp(m),
  })),
});

/* === Article Editor — programa editorial admin === */
AppRegistry.registerLazy({
  id: 'article-editor',
  title: 'Editor de artículos',
  icon: FileText,
  iconType: 'document',
  singleton: false,
  requires: 'admin',
  layout: 'padded',
  estilo: 'vst',
  load: () => import('../../desktop/apps/article-editor/article-editor').then(m => ({
    render: (ctx: RenderContext): MountedView => m.renderArticleEditor(ctx),
  })),
});

/* === Project Editor — programa editorial admin === */
AppRegistry.registerLazy({
  id: 'project-editor',
  title: 'Editor de proyectos',
  icon: FolderCode,
  iconType: 'folder',
  singleton: false,
  requires: 'admin',
  layout: 'padded',
  estilo: 'vst',
  load: () => import('../../desktop/apps/project-editor/project-editor').then(m => ({
    render: (ctx: RenderContext): MountedView => m.renderProjectEditor(ctx),
  })),
});

/* === Product Editor — programa editorial admin === */
AppRegistry.registerLazy({
  id: 'product-editor',
  title: 'Editor de productos',
  icon: ShoppingBag,
  iconType: 'application',
  singleton: false,
  requires: 'admin',
  layout: 'padded',
  estilo: 'vst',
  load: () => import('../../desktop/apps/product-editor/product-editor').then(m => ({
    render: (ctx: RenderContext): MountedView => m.renderProductEditor(ctx),
  })),
});

type MediaLibraryModule = typeof import('../../desktop/apps/media-library/media-library');

function renderMediaLibraryApp(module: MediaLibraryModule, ctx: RenderContext): MountedView {
  dispatchEvent({ type: 'app_opened', appId: 'media-library' });
  const view = module.createMediaLibraryPreview({ signal: ctx.signal });
  /* [018A-1 F3] La franja de acciones (subir archivo) viaja en
   * MountedView.actions; el shell la coloca igual en desktop y móvil. */
  return {
    element: view.element,
    actions: view.actions,
    destroy: () => {
      view.destroy();
      dispatchEvent({ type: 'app_closed', appId: 'media-library' });
    },
  };
}

/* === Media Library — biblioteca de media admin === */
AppRegistry.registerLazy({
  id: 'media-library',
  title: 'Biblioteca de media',
  icon: FolderOpen,
  iconType: 'folder',
  singleton: true,
  requires: 'admin',
  layout: 'padded',
  estilo: 'vst',
  /* [018A-71] Grupo "Ver" en el app toolbar REAL de la ventana: filtro de
   * tipo y vista biblioteca/papelera separados con un separador, checkmark
   * del activo vía isActive de los comandos media:*. */
  toolbar: [
    {
      label: 'Ver',
      items: [
        'media:filter-all',
        'media:filter-image',
        'media:filter-audio',
        'media:filter-video',
        '---',
        'media:view-library',
        'media:view-trash',
      ],
    },
  ],
  load: () => import('../../desktop/apps/media-library/media-library').then(m => ({
    render: (ctx: RenderContext): MountedView => renderMediaLibraryApp(m, ctx),
  })),
});
