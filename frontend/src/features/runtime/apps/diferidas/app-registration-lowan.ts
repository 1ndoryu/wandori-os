/* wandori.os - Registro de lowAn (lazy, 0 KB en index-*.js)
 * Motor 3D low-poly PS2 agent-native. El iframe mismo-origen carga /apps/lowan/
 * (dist-web servido por Axum); el host generico vst-host sincroniza data-tema y
 * cierra con wandori:cerrar. lowAn libera WebGL2, RAF, listeners y WASM en destroy. */
import { Box } from 'lucide';
import { AppRegistry } from '../app-registry';
import { createPathDeepLink } from '../../session/deep-links';
import { dispatchEvent } from '../../../analytics/dispatcher';
import type { MountedView, RenderContext } from '../../../../core/lifecycle';

type CrearVistaVst = typeof import('../../../desktop/vst-host').crearVistaVst;

function crearRenderLowan(crear: CrearVistaVst): (ctx: RenderContext) => MountedView {
  return (ctx: RenderContext): MountedView => {
    dispatchEvent({ type: 'app_opened', appId: 'lowan' });
    const vista = crear(ctx, { id: 'lowan', titulo: 'lowAn', base: '/apps' });
    return {
      element: vista.element,
      destroy: () => {
        vista.destroy?.();
        dispatchEvent({ type: 'app_closed', appId: 'lowan' });
      },
    };
  };
}

AppRegistry.registerLazy({
  id: 'lowan',
  title: 'lowAn',
  icon: Box,
  iconType: 'application',
  singleton: true,
  requires: 'public',
  routePatterns: ['/lowan'],
  deepLink: createPathDeepLink('/lowan'),
  layout: 'full-bleed',
  sinToolbar: true,
  grupoAside: 'programming',
  enMenuAplicaciones: true,
  tamanoInicial: { ancho: 1120, alto: 760 },
  load: () =>
    import('../../../desktop/vst-host')
      .then((m) => ({ render: crearRenderLowan(m.crearVistaVst) }))
      .catch((err: unknown) => { throw err; }),
});