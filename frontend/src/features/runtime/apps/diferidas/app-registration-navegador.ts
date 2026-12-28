/* wandori.os — Registro del Navegador (lazy)
 * Programa del OS con barra de navegador que carga la página «Todos los VST»
 * (wandori.us/vst). Su código (three.js y la escena 3D) entra en un chunk
 * perezoso y solo se descarga al abrir la ventana; «Todos los VST» del aside
 * y el menú de Aplicaciones lo abren con openAppWindow('navegador'). */
import { Navegador } from '../../../../components/ui/icons/navegador';
import { AppRegistry } from '../app-registry';
import { createPathDeepLink } from '../../session/deep-links';
import { dispatchEvent } from '../../../analytics/dispatcher';
import type { MountedView, RenderContext } from '../../../../core/lifecycle';

type RenderPagina = (ctx: RenderContext) => MountedView;

/* El render envuelve la vista para emitir app_opened/app_closed como el resto. */
function montarApp(ctx: RenderContext, renderPagina: RenderPagina): MountedView {
  dispatchEvent({ type: 'app_opened', appId: 'navegador' });
  const vista = renderPagina(ctx);
  return {
    element: vista.element,
    destroy: () => {
      vista.destroy?.();
      dispatchEvent({ type: 'app_closed', appId: 'navegador' });
    },
  };
}

async function cargarNavegador(): Promise<{ render: RenderPagina }> {
  const modulo = await import('../../../navegador/navegador');
  return { render: (ctx) => montarApp(ctx, modulo.renderNavegador) };
}

AppRegistry.registerLazy({
  id: 'navegador',
  title: 'Navegador',
  icon: Navegador,
  iconType: 'application',
  singleton: true,
  requires: 'public',
  routePatterns: ['/navegador'],
  deepLink: createPathDeepLink('/navegador'),
  layout: 'full-bleed',
  /* La página 3D no usa la toolbar «Ventana»: barra propia de navegador y nada más. */
  sinToolbar: true,
  /* Programa de utilidad, como la Terminal; no es un VST de Música. */
  grupoAside: 'programming',
  enMenuAplicaciones: true,
  /* Siempre expandida al abrir (peticion de la usuaria); al restaurar usa tamanoInicial. */
  openMaximized: true,
  tamanoInicial: { ancho: 1120, alto: 760 },
  load: cargarNavegador,
});
