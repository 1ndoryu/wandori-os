/* wandori.os — App Registration
 * Registra todas las apps del OS en el AppRegistry.
 * Cada app define su id, título, icono, capacidades y render function.
 * Las apps solo devuelven contenido; el shell crea la ventana. */

import { Folder, FileText, FolderCode, UserRound, Store, ClipboardList, Download, Pencil } from 'lucide';
import { createEl } from '../../../utils/dom';
import { AppRegistry } from './app-registry';
import { createPathDeepLink } from '../session/deep-links';
import { updateWindowInstance, windowStore } from '../session/window-manager';
import { createFinderPreview } from '../../desktop/apps/finder/finder-preview';
import { createReaderPreview, type ReaderOptions } from '../../desktop/apps/reader/reader-preview';
import { dispatchEvent } from '../../analytics/dispatcher';
import type { MountedView, RenderContext } from '../../../core/lifecycle';
import { mountAccountView } from './account-view';
import { createDownloadsView, createOrdersView, createStoreView } from '../../commerce/store-view';
import { initMediaGallerySync } from '../workspace/sync/media-gallery-sync';
import { Terminal } from '../../../components/ui/icons/terminal';
import './app-registration-admin';
import { registerContentApps } from './app-registration-content';

/* === Finder === */
AppRegistry.register({
  id: 'finder',
  /* [018A-87] La carpeta del workspace ahora es "Documentos", no "Galería". */
  title: 'Documentos',
  icon: Folder,
  iconType: 'folder',
  singleton: false,
  requires: 'public',
  routePatterns: ['/gallery'],
  deepLink: createPathDeepLink('/gallery'),
  layout: 'full-bleed',
  /* [018A-88] El menú Archivo expone la misma creación que el menú
   * contextual del Finder. Los comandos adminOnly se ocultan solos para
   * usuarios public (isAvailable), sin if/else aquí.
   * [018A-90] finder:new-folder se consolidó en workspace:create-folder. */
  toolbar: [
    { label: 'Archivo', items: ['workspace:create-folder', 'article:new', 'projects:new', 'product:new', 'media:upload'] },
  ],
  render: (ctx: RenderContext): MountedView => {
    dispatchEvent({ type: 'app_opened', appId: 'finder' });

    const folderId = ctx.params?.folderId ?? 'desktop';

    const content = createFinderPreview({
      folderId,
      onOpenApp: (appId: string, params?: Record<string, string>) => {
        void import('../session/route-app-adapter').then(m => m.openAppWindow(appId, params)).catch((error: unknown) => { console.error('[apps] no se pudo abrir la aplicación', error); });
      },
      onNavigate: (folderId: string, label: string) => {
        /* [018A-77] La navegación interna del Finder debe propagarse al
         * windowStore (title + params/_paramKey), no solo al DOM. Sin esto la
         * taskbar queda desincronizada y reabrir la carpeta de origen no hace
         * nada: findExistingWindow matchea por _paramKey viejo y solo enfoca
         * una ventana que ya está mostrando otra carpeta. El shell deriva el
         * título de la barra desde el store en su update. */
        const win = windowStore.get().find(w => w.content === content);
        if (win) updateWindowInstance(win.instanceId, { title: label, params: { folderId } });
      },
    });

    return {
      element: content,
      destroy: () => { dispatchEvent({ type: 'app_closed', appId: 'finder' }); },
    };
  },
});

/* === Reader === */
AppRegistry.register({
  id: 'reader',
  title: 'Documento',
  icon: FileText,
  iconType: 'document',
  singleton: false,
  requires: 'public',
  routePatterns: ['/article/:slug'],
  deepLink: createPathDeepLink('/article/:slug', ['slug']),
  layout: 'full-bleed',
  render: (ctx: RenderContext): MountedView => {
    dispatchEvent({ type: 'app_opened', appId: 'reader' });

    /* `slug` es el único identificador público permitido por el deep link.
     * `resourceId` pertenece al workspace y no puede convertirse implícitamente
     * en slug: resolverlo requerirá un envelope público autorizado. */
    const opts: ReaderOptions = {
      slug: ctx.params?.slug,
      title: ctx.params?.title,
    };
    const content = createReaderPreview(opts);

    return {
      element: content,
      destroy: () => { dispatchEvent({ type: 'app_closed', appId: 'reader' }); },
    };
  },
});

/* === Cuenta === */
AppRegistry.register({
  id: 'account',
  title: 'Cuenta',
  icon: UserRound,
  iconType: 'application',
  singleton: true,
  requires: 'public',
  routePatterns: ['/login'],
  deepLink: createPathDeepLink('/login'),
  layout: 'centered',
  estilo: 'vst',
  render: (ctx: RenderContext): MountedView => {
    dispatchEvent({ type: 'app_opened', appId: 'account' });
    const view = mountAccountView(ctx);
    return {
      element: view.element,
      destroy: () => {
        view.destroy?.();
        dispatchEvent({ type: 'app_closed', appId: 'account' });
      },
    };
  },
});

/* === Comercio === */
for (const commerceApp of [
  { id: 'store', title: 'Tienda', icon: Store, route: '/store', render: (ctx: RenderContext) => createStoreView(ctx.signal) },
  { id: 'orders', title: 'Pedidos', icon: ClipboardList, route: '/orders', render: (ctx: RenderContext) => ({ element: createOrdersView(ctx.signal), destroy: () => {} }) },
  { id: 'downloads', title: 'Descargas', icon: Download, route: '/downloads', render: (ctx: RenderContext) => ({ element: createDownloadsView(ctx.signal), destroy: () => {} }) },
] as const) {
  AppRegistry.register({
    id: commerceApp.id,
    title: commerceApp.title,
    icon: commerceApp.icon,
    iconType: 'application',
    singleton: true,
    requires: 'public',
    routePatterns: [commerceApp.route],
    deepLink: createPathDeepLink(commerceApp.route),
    layout: 'padded',
    render: (ctx: RenderContext): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: commerceApp.id });
      const view = commerceApp.render(ctx);
      return { element: view.element, destroy: () => { view.destroy(); dispatchEvent({ type: 'app_closed', appId: commerceApp.id }); } };
    },
  });
}

registerContentApps();

/* === Terminal Linux (POC UNK-2026-12-24) === */
AppRegistry.registerLazy({
  id: 'terminal-linux',
  title: 'Terminal',
  icon: Terminal,
  iconType: 'application',
  singleton: true,
  /* POC (plan UNK): en el taller (localhost) abre tambien sin sesion, como
   * invitada; en produccion sigue exigiendo admin. El relay LLM del backend
   * mantiene su propia exigencia de sesion admin en servidor. */
  requires: location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? 'public' : 'admin',
  routePatterns: ['/terminal'],
  deepLink: createPathDeepLink('/terminal'),
  layout: 'full-bleed',
  grupoAside: 'programming',
  enMenuAplicaciones: true,
  tamanoInicial: { ancho: 860, alto: 540 },
  load: () => import('../../terminal/terminal-linux').then(m => ({
    render: (ctx: RenderContext): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'terminal-linux' });
      const view = m.renderTerminalLinux(ctx);
      return {
        element: view.element,
        destroy: () => {
          view.destroy?.();
          dispatchEvent({ type: 'app_closed', appId: 'terminal-linux' });
        },
      };
    },
  })),
});

/* === Editor de iconos (plan ICONEDIT-2026-12-25) === */
AppRegistry.registerLazy({
  id: 'icon-editor',
  title: 'Editor de iconos',
  icon: Pencil,
  iconType: 'application',
  singleton: true,
  /* Misma puerta que la Terminal: en el taller (localhost) abre tambien
   * sin sesion; en produccion exige admin. Las ediciones viven solo en
   * el localStorage de este navegador. */
  requires: location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? 'public' : 'admin',
  routePatterns: ['/icon-editor'],
  deepLink: createPathDeepLink('/icon-editor'),
  layout: 'padded',
  grupoAside: 'programming',
  enMenuAplicaciones: true,
  tamanoInicial: { ancho: 620, alto: 480 },
  load: () => import('../../icon-editor/icon-editor').then(m => ({
    render: (): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'icon-editor' });
      const view = m.renderIconEditor();
      return {
        element: view.element,
        destroy: () => { dispatchEvent({ type: 'app_closed', appId: 'icon-editor' }); },
      };
    },
  })),
});

/* === Projects === */
AppRegistry.registerLazy({
  id: 'projects',
  title: 'Proyectos',
  icon: FolderCode,
  iconType: 'folder',
  singleton: true,
  requires: 'public',
  routePatterns: ['/projects'],
  deepLink: createPathDeepLink('/projects'),
  toolbar: [
    { label: 'Archivo', items: ['projects:new'] },
  ],
  load: () => import('../../../pages/projects').then(m => ({
    render: (ctx: RenderContext): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'projects' });
      /* [317A-2] Contenedor con fill-height: los estados vacios centrados ocupan toda la ventana. */
      const container = createEl('div', { className: 'app-contenedor' });
      void m.renderProjects().then(el => {
        if (!ctx.signal.aborted) container.appendChild(el);
      }).catch((error: unknown) => { console.error('[proyectos] no se pudo pintar la lista', error); });
      return {
        element: container,
        destroy: () => { dispatchEvent({ type: 'app_closed', appId: 'projects' }); },
      };
    },
  })),
});

/* [018A-87] Puente media → escritorio: al subir un archivo aterriza como nodo
 * en su subcarpeta de "Documentos" (Imágenes/Audio/Vídeo/Documentos) y el admin
 * lo propaga con "Publicar escritorio". Se inicializa aquí (no en main.ts,
 * que tiene cambios ajenos en curso) porque este módulo se carga siempre con
 * el shell y el registro es idempotente. */
initMediaGallerySync();
