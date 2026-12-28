/* wandori.os - Registro de VST embebidos (plan VSTREP F3) y de task
 * Cada programa embebido se declara aqui con registerLazy: su codigo solo entra en
 * el chunk perezoso del host (nada en index-*.js) y el artefacto web se pide
 * al backend en /vst/<id>/ al abrir la ventana (o a su Vite propio en dev).
 * Los VST se abren desde la carpeta VST del escritorio y el menu Aplicaciones;
 * task vive en el escritorio como icono propio (TASK_NODES). */
import { Calavera } from '../../../../components/ui/icons/calavera';
import { Granos } from '../../../../components/ui/icons/gramos';
import { Separador } from '../../../../components/ui/icons/separador';
import { Pulso } from '../../../../components/ui/icons/pulso';
import { Task } from '../../../../components/ui/icons/task';
import { AppRegistry } from '../app-registry';
import { createPathDeepLink } from '../../session/deep-links';
import { dispatchEvent } from '../../../analytics/dispatcher';
import type { IconNode } from 'lucide';
import type { MountedView, RenderContext } from '../../../../core/lifecycle';

type CrearVistaVst = typeof import('../../../desktop/vst-host').crearVistaVst;
type Base = string | undefined;

/** Lee un flag de localStorage sin tumbar la apertura si no esta disponible. */
function leerFlag(clave: string): string | undefined {
  let valor: string | undefined;
  try {
    valor = globalThis.localStorage?.getItem(clave) ?? undefined;
  } catch (err) {
    console.warn('[wandori] no se pudo leer el flag de dev', err);
    valor = undefined;
  }
  return valor;
}

/* Dev vivo del programa: con import.meta.env.DEV y el flag local
 * `wandori:vst-dev-<id>` (URL del Vite propio del producto), el iframe apunta
 * ahi y cada cambio de interfaz se ve al instante, sin rebuild ni sync de
 * artefacto. Replica conserva su flag historico `wandori:vst-dev` como
 * respaldo. Sin flag (o en build) manda el artefacto publicado en /vst. */
function enLocalhost(): boolean {
  return import.meta.env.DEV || globalThis.location.hostname === 'localhost' || globalThis.location.hostname === '127.0.0.1';
}

/* Puertos locales de los Vite propios en el taller (tuneles de sentinela). En dev del OS mandan por defecto; el flag `wandori:vst-dev-<id>` los pisa. */
const DEV_POR_ID: Record<string, string> = {
  replica: 'http://127.0.0.1:3184',
  gramo: 'http://127.0.0.1:14173',
  separador: 'http://127.0.0.1:14174',
  pulso: 'http://127.0.0.1:14175',
};

function baseDevOverride(id: string): Base {
  if (!enLocalhost()) return undefined;
  const propio = leerFlag(`wandori:vst-dev-${id}`);
  if (propio) return propio;
  if (id === 'replica') { const historico = leerFlag('wandori:vst-dev'); if (historico) return historico; }
  return import.meta.env.DEV ? DEV_POR_ID[id] : undefined;
}

/* task no es un VST servido desde /vst: es una app web completa (su propio
 * backend sirve el frontend). En dev manda su Vite del taller (flag
 * `wandori:task-dev`, defecto el tunel 127.0.0.1:14190); en build, su dominio. */
function baseTask(): string {
  const flag = leerFlag('wandori:task-dev');
  if (flag) return flag;
  if (enLocalhost()) return 'http://127.0.0.1:14190';
  return 'https://task.wandori.us';
}

function renderVst(id: string, titulo: string, crear: CrearVistaVst, base: () => Base, opts: { sesionProyecto?: boolean; redimensionable?: boolean } = {}) {
  return (ctx: RenderContext): MountedView => {
    dispatchEvent({ type: 'app_opened', appId: id });
    const vista = crear(ctx, { id, titulo, base: base(), sesionProyecto: opts.sesionProyecto, redimensionable: opts.redimensionable });
    return {
      element: vista.element,
      destroy: () => {
        vista.destroy?.();
        dispatchEvent({ type: 'app_closed', appId: id });
      },
    };
  };
}

/* VST propio servido desde /vst/<id>/: la barra de la app hace de ventana
 * (sinMarco) y pide minimizar/cerrar/mover al host por mensaje. */
function registrarVst(id: string, titulo: string, icon: IconNode, tamanoInicial: { ancho: number; alto: number }): void {
  AppRegistry.registerLazy({
    id,
    title: titulo,
    icon,
    iconType: 'application',
    singleton: true,
    requires: 'public',
    /* URL pública compartible: al enfocar la ventana la URL pasa a /<id> (window-url-sync)
     * y al abrir wandori.us/<id> el router abre este programa, como el resto de apps. */
    routePatterns: [`/${id}`],
    deepLink: createPathDeepLink(`/${id}`),
    layout: 'full-bleed',
    sinMarco: true,
    tamanoInicial,
    enMenuAplicaciones: true,
    load: () => import('../../../desktop/vst-host').then((m) => ({ render: renderVst(id, titulo, m.crearVistaVst, () => baseDevOverride(id)) })),
  });
}

registrarVst('replica', 'Réplica', Calavera, { ancho: 896, alto: 656 });
/* Gramo: 80 % de su diseño 1120×760, el mismo criterio que Réplica. */
registrarVst('gramo', 'Gramo', Granos, { ancho: 896, alto: 608 });
/* Separador: 80 % de su diseño 1120×860. Sin wasm: su artefacto publicado
 * es solo interfaz (ver plan SEP); en dev manda el flag propio. */
registrarVst('separador', 'Separador', Separador, { ancho: 896, alto: 688 });
/* Pulso: 80 % de su diseno 1120x758, el mismo criterio que Gramo. El alto redondea (606,4 -> 607): truncar dejaba el borde inferior fuera del iframe. */
registrarVst('pulso', 'Pulso', Pulso, { ancho: 896, alto: 607 });

/* task se embebe con el mismo host generico pero con base absoluta. Su ventana
 * es como la de la app de Windows: sin marco del OS (sinMarco), porque la
 * pagina dibuja el suyo — franja de arrastre y botones min/max/cerrar arriba a
 * la derecha, que actuan sobre esta ventana por mensaje — y abre a 1280x800,
 * el tamano de su ventana de escritorio (tauri.conf); el OS lo reduce si no cabe. */
AppRegistry.registerLazy({
  id: 'task',
  title: 'Task',
  icon: Task,
  iconType: 'application',
  singleton: true,
  requires: 'public',
  routePatterns: ['/task'],
  deepLink: createPathDeepLink('/task'),
  layout: 'full-bleed',
  sinMarco: true,
  /* Menos ancha que la de escritorio (1280): 960x800 al abrir. */
  tamanoInicial: { ancho: 960, alto: 800 },
  enMenuAplicaciones: true,
  /* No es un VST: en el aside vive en Programación, no entre los de Música. */
  grupoAside: 'programming',
  /* Con la sesión del proyecto (sin login propio) y redimensionable desde
   * los bordes: el iframe se queda el puntero dentro de la ventana. */
  load: () => import('../../../desktop/vst-host').then((m) => ({ render: renderVst('task', 'task', m.crearVistaVst, baseTask, { sesionProyecto: true, redimensionable: true }) })),
});