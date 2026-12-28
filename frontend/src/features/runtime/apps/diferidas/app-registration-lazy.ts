/* wandori.os — App Registration (apps de carga diferida)
 * Terminal Linux, Editor de iconos y Proyectos: su codigo se importa al abrir
 * la ventana para no arrastrarlo al bundle inicial del shell. */

import { FolderCode, Pencil } from 'lucide';
import { createEl } from '../../../../utils/dom';
import { AppRegistry } from '../app-registry';
import { createPathDeepLink } from '../../session/deep-links';
import { dispatchEvent } from '../../../analytics/dispatcher';
import type { MountedView, RenderContext } from '../../../../core/lifecycle';
import { Terminal } from '../../../../components/ui/icons/terminal';

/** Envuelve una vista para avisar de la apertura y el cierre de la app. */
function vistaConAviso(appId: string, view: MountedView): MountedView {
  return {
    element: view.element,
    destroy: () => {
      view.destroy?.();
      dispatchEvent({ type: 'app_closed', appId });
    },
  };
}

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
  load: () => import('../../../terminal/terminal-linux').then(m => ({
    render: (ctx: RenderContext): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'terminal-linux' });
      return vistaConAviso('terminal-linux', m.renderTerminalLinux(ctx));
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
  /* Publico: cualquiera puede abrirlo; las ediciones son privadas por
   * persona (con cuenta en su cuenta y sin cuenta en su navegador). */
  requires: 'public',
  routePatterns: ['/icon-editor'],
  deepLink: createPathDeepLink('/icon-editor'),
  layout: 'padded',
  grupoAside: 'programming',
  enMenuAplicaciones: true,
  tamanoInicial: { ancho: 620, alto: 480 },
  load: () => import('../../../icon-editor/icon-editor').then(m => ({
    render: (): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'icon-editor' });
      return vistaConAviso('icon-editor', m.renderIconEditor());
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
  load: () => import('../../../../pages/projects').then(m => ({
    render: (ctx: RenderContext): MountedView => {
      dispatchEvent({ type: 'app_opened', appId: 'projects' });
      /* [317A-2] Contenedor con fill-height: los estados vacios centrados ocupan toda la ventana. */
      const container = createEl('div', { className: 'app-contenedor' });
      void m.renderProjects().then(el => {
        if (!ctx.signal.aborted) container.appendChild(el);
      }).catch((error: unknown) => { console.error('[proyectos] no se pudo pintar la lista', error); });
      return vistaConAviso('projects', { element: container });
    },
  })),
});
