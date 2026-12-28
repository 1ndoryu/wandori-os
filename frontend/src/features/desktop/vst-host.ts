/* wandori.os - Host generico de VST embebidos (plan VSTREP F3)
 * Un unico anfitrion para cualquier VST: iframe mismo-origen a /vst/<id>/ sin
 * sandbox (el AudioContext lo exige), cierre ordenado con `wandori:cerrar` y
 * teardown idempotente respetando ctx.signal. Nada del producto vive aqui:
 * el artefacto (index, assets, .wasm, worklet) lo sirve el backend desde
 * VST_DIR y solo se descarga al abrir la ventana (iframe perezoso). */
import { createEl } from '../../utils/dom';
import type { MountedView, RenderContext } from '../../core/lifecycle';
import { closeWindow, minimizeWindow, toggleMaximizeWindow, updateWindowBounds, windowStore } from '../runtime/session/window-manager';
import { authAccountName, authStore } from '../../store';

export interface OpcionesVistaVst {
  /** Id del VST: carpeta bajo VST_DIR y primer segmento de la URL. */
  readonly id: string;
  /** Titulo accesible del iframe. */
  readonly titulo?: string;
  /** Base de servido (defecto `/vst`); en dev Vite lo proxya al backend. */
  readonly base?: string;
  /** Envía la sesión del proyecto al iframe (`wandori:sesion`): task la usa como
   * su login cuando va embebida; sin cuenta del OS, entra de invitada. */
  readonly sesionProyecto?: boolean;
  /** Tiradores de resize en los bordes (task): el iframe se queda el puntero
   * dentro y el resize del escritorio no llegaria a la ventana. */
  readonly redimensionable?: boolean;
}

const ID_VALIDO = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;

/** Avisa al VST que cierre (AudioContext/worklet) y vacia el iframe. Idempotente. */
export function cerrarIframeVst(iframe: HTMLIFrameElement): void {
  try {
    iframe.contentWindow?.postMessage('wandori:cerrar', '*');
  } catch {
    // Sin ventana (ya navegada): basta con vaciar el src.
  }
  iframe.removeAttribute('src');
  iframe.src = 'about:blank';
}

/* Agarre de redimensionado en los bordes del host: el iframe se queda los
 * eventos de su interior, asi que el resize clasico del escritorio (sobre el
 * elemento ventana) no llega nunca; estos tiradores transparentes, en el DOM
 * del OS sobre el iframe, mueven los bounds de la ventana. Maximizada, el
 * primer tiron solo restaura (mismo criterio que arrastrar de la barra). */
const ZONAS_AGARRE: { zona: string; clase: string }[] = [
  { zona: 'n', clase: 'vst-host__agarre--n' },
  { zona: 's', clase: 'vst-host__agarre--s' },
  { zona: 'e', clase: 'vst-host__agarre--e' },
  { zona: 'o', clase: 'vst-host__agarre--o' },
  { zona: 'ne', clase: 'vst-host__agarre--ne' },
  { zona: 'no', clase: 'vst-host__agarre--no' },
  { zona: 'se', clase: 'vst-host__agarre--se' },
  { zona: 'so', clase: 'vst-host__agarre--so' },
];

function agregarAgarresResize(contenedor: HTMLElement, idDeEsta: () => string | undefined): () => void {
  let inicio: { x: number; y: number; w: number; h: number; px: number; py: number; zona: string } | null = null;
  const alMover = (ev: PointerEvent) => {
    const id = idDeEsta();
    if (!id || !inicio) return;
    const dx = ev.clientX - inicio.px;
    const dy = ev.clientY - inicio.py;
    const z = inicio.zona;
    const bounds: { x?: number; y?: number; w?: number; h?: number } = {};
    if (z.includes('e')) bounds.w = Math.max(280, inicio.w + dx);
    if (z.includes('o')) { bounds.w = Math.max(280, inicio.w - dx); bounds.x = inicio.x + (inicio.w - bounds.w); }
    if (z.includes('s')) bounds.h = Math.max(180, inicio.h + dy);
    if (z.includes('n')) { bounds.h = Math.max(180, inicio.h - dy); bounds.y = inicio.y + (inicio.h - bounds.h); }
    updateWindowBounds(id, bounds);
  };
  const alSoltar = () => {
    inicio = null;
    globalThis.removeEventListener('pointermove', alMover);
    globalThis.removeEventListener('pointerup', alSoltar);
  };
  const agarres = ZONAS_AGARRE.map(({ zona, clase }) => {
    const tirador = createEl('div', { className: `vst-host__agarre ${clase}`, title: 'Cambiar el tamaño' });
    tirador.addEventListener('pointerdown', (ev) => {
      const id = idDeEsta();
      if (!id) return;
      ev.preventDefault();
      ev.stopPropagation();
      const entrada = windowStore.get().find((w) => w.instanceId === id);
      if (!entrada) return;
      if (entrada.state === 'maximized') { toggleMaximizeWindow(id); return; }
      inicio = { ...entrada.bounds, px: ev.clientX, py: ev.clientY, zona };
      globalThis.addEventListener('pointermove', alMover);
      globalThis.addEventListener('pointerup', alSoltar);
    });
    contenedor.appendChild(tirador);
    return tirador;
  });
  return () => { alSoltar(); agarres.forEach((t) => t.remove()); };
}
function moverVentanaPropia(contenedor: HTMLElement, dx: number, dy: number): void {
  const id = windowStore.get().find((w) => w.content === contenedor)?.instanceId;
  if (!id || (!dx && !dy)) return;
  let entry = windowStore.get().find((w) => w.instanceId === id);
  if (!entry) return;
  if (entry.state === 'maximized') {
    toggleMaximizeWindow(id);
    entry = windowStore.get().find((w) => w.instanceId === id) ?? entry;
  }
  updateWindowBounds(id, { x: entry.bounds.x + dx, y: entry.bounds.y + dy });
}

function manejarMensajeMarco(ev: MessageEvent, iframe: HTMLIFrameElement, origenIframe: string, contenedor: HTMLElement): void {
  if (ev.origin !== origenIframe || ev.source !== iframe.contentWindow) return;
  const m = ev.data as { tipo?: unknown; dx?: unknown; dy?: unknown; modo?: unknown } | null;
  if (!m || typeof m !== 'object') return;
  const id = windowStore.get().find((w) => w.content === contenedor)?.instanceId;
  if (!id) return;
  if (m.tipo === 'wandori:minimizar') minimizeWindow(id);
  else if (m.tipo === 'wandori:maximizar') toggleMaximizeWindow(id);
  else if (m.tipo === 'wandori:cerrar-ventana') closeWindow(id);
  else if (m.tipo === 'wandori:mover') moverVentanaPropia(contenedor, Number(m.dx) || 0, Number(m.dy) || 0);
  // «Descargar» junto al selector de presets del VST web: con Stripe se abre el modal de pago embebido (tarjeta dentro); con prueba gratuita, la cuenta reúne la descarga del instalador.
  else if (m.tipo === 'wandori:descargar-vst') {
    if (m.modo === 'stripe') {
      void import('../runtime/apps/licensing-panel')
        .then((mm) => mm.abrirCheckoutEmbebido())
        .catch(() => undefined);
    } else {
      void import('../runtime/session/route-app-adapter')
        .then((mm) => mm.openAppWindow('account'))
        .catch(() => undefined);
    }
  }
}

export function crearVistaVst(ctx: RenderContext, opciones: OpcionesVistaVst): MountedView {
  const contenedor = createEl('div', { className: 'vst-host' });
  if (!ID_VALIDO.test(opciones.id)) {
    contenedor.appendChild(createEl('p', {
      className: 'vst-host__error',
      textContent: `VST no disponible: identificador invalido (${opciones.id}).`,
    }));
    return { element: contenedor, destroy: () => contenedor.remove() };
  }

  /* Base absoluta solo en dev (Vite propio del VST en otro puerto, flag local del registro):
   * el origen del iframe manda para mensajes y tema; en produccion es el mismo origen. */
  const baseCruda = opciones.base ?? '/vst';
  const absoluta = /^https?:\/\//.test(baseCruda);
  const origenIframe = absoluta ? new URL(baseCruda).origin : globalThis.location.origin;

  const aviso = createEl('p', { className: 'vst-host__aviso', textContent: 'Cargando…' });
  const iframe = createEl('iframe', {
    className: 'vst-host__iframe',
    title: opciones.titulo ?? opciones.id,
    loading: 'lazy',
  });
  iframe.setAttribute('allow', 'autoplay');
  /* Sesión del proyecto hacia el iframe (solo task): al cargar y si cambia en el OS.
   * Sin cuenta va `cuenta: null` y el invitado es cosa de la app embebida. */
  const enviarSesion = (): void => {
    if (!opciones.sesionProyecto) return;
    const auth = authStore.get();
    iframe.contentWindow?.postMessage({
      tipo: 'wandori:sesion',
      cuenta: auth.isAuthenticated ? (auth.userEmail ?? null) : null,
      nombre: auth.isAuthenticated ? authAccountName(auth) : null,
    }, origenIframe);
  };
  const dejarDeEscucharSesion = opciones.sesionProyecto ? authStore.subscribeSimple(enviarSesion) : () => undefined;
  /* El audio del VST necesita activacion del usuario EN su frame: un clic en el escritorio
   * no transfiere activacion al hijo recien creado, pero un mensaje lanzado durante ese
   * clic si despierta su contexto (transporteWeb). Se avisa en cada clic del escritorio. */
  const despertar = (): void => {
    iframe.contentWindow?.postMessage({ tipo: 'wandori:despertar' }, origenIframe);
  };
  globalThis.document.addEventListener('pointerdown', despertar, true);
  iframe.addEventListener('load', () => { aviso.remove(); enviarSesion(); despertar(); });
  iframe.addEventListener('error', () => {
    aviso.textContent = 'No se pudo cargar el VST (revisa que dist-web este servido en /vst/' + opciones.id + '/).';
  });
  /* La barra propia de la app (marco propio, sinMarco) pide estas acciones por mensaje:
   * su botón de cerrar/minimizar y el arrastre actúan sobre ESTA ventana del escritorio. */
  const instanceIdPropio = (): string | undefined =>
    windowStore.get().find((w) => w.content === contenedor)?.instanceId;
  const alMensajeMarco = (ev: MessageEvent): void => manejarMensajeMarco(ev, iframe, origenIframe, contenedor);
  globalThis.addEventListener('message', alMensajeMarco);

  /* Tema del OS hacia el iframe: nace como ?tema= y se reenvia por mensaje si cambia
   * (data-tema de la raiz lo cubre tambien en modo system). El VST lo aplica en su puente. */
  /* Ids del sistema de temas de los VST (plugin-base): base (= claro del OS, sin atributo),
   * oscuro, analogico. `claro` no es un id valido ahi y caeria a su defecto. */
  const temaActual = (): 'base' | 'oscuro' | 'analogico' => {
    const attr = document.documentElement.getAttribute('data-tema');
    return attr === 'oscuro' ? 'oscuro' : attr === 'analogico' ? 'analogico' : 'base';
  };
  const observadorTema = new MutationObserver(() => {
    iframe.contentWindow?.postMessage({ tipo: 'wandori:tema', tema: temaActual() }, origenIframe);
  });
  observadorTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

  const base = baseCruda.replace(/\/$/, '');
  // ?wandori=1: marca modoWeb en la pagina del VST (plugin-base lo lee de la URL).
  // Con base absoluta (dev) la URL ya es la raiz del VST: no lleva el segmento <id>.
  iframe.src = absoluta ? `${base}/?wandori=1&tema=${temaActual()}` : `${base}/${opciones.id}/?wandori=1&tema=${temaActual()}`;
  contenedor.append(iframe, aviso);
  const quitarAgarres = opciones.redimensionable ? agregarAgarresResize(contenedor, instanceIdPropio) : () => undefined;

  let destruida = false;
  const destroy = (): void => {
    if (destruida) return;
    destruida = true;
    ctx.signal.removeEventListener('abort', destroy);
    globalThis.removeEventListener('message', alMensajeMarco);
    globalThis.document.removeEventListener('pointerdown', despertar, true);
    dejarDeEscucharSesion();
    quitarAgarres();
    observadorTema.disconnect();
    cerrarIframeVst(iframe);
    aviso.remove();
    iframe.remove();
  };
  ctx.signal.addEventListener('abort', destroy, { once: true });
  return { element: contenedor, destroy };
}