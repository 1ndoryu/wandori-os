/* wandori.os — Licensing Panel
 * [UNIF-2026-12-24] Suscripcion, dispositivos y descargas VST dentro de la
 * ventana Cuenta. Habla con /api/billing/*, /api/devices y el catalogo
 * /api/plugins + /api/releases/latest del trasplante de licencias. */

import { createEl } from '../../../utils/dom';
import { generatedFetcher, unwrapGeneratedResponse, type GeneratedResponse } from '../../../api/client';

interface BillingStatus {
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  trial_until: string | null;
}

interface DeviceRow {
  id: string;
  device_name: string;
  os_info: string;
}

interface PluginRow {
  slug: string;
  name: string;
  latest_version: string | null;
}

interface LatestRelease {
  latest_version: string;
  download_url?: string;
  artifact?: { id: string; filename: string };
}

async function getJson<T>(path: string): Promise<T> {
  const respuesta = await generatedFetcher<GeneratedResponse<T>>(path);
  return unwrapGeneratedResponse<T>(respuesta, [200]);
}

async function postJson<T>(path: string, cuerpo: Record<string, unknown>): Promise<T> {
  const respuesta = await generatedFetcher<GeneratedResponse<T>>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  return unwrapGeneratedResponse<T>(respuesta, [200]);
}

function boton(etiqueta: string, aria: string, onClick: () => void): HTMLButtonElement {
  const b = createEl('button', {
    type: 'button',
    className: 'boton boton-con-icono account-app__action',
    'aria-label': aria,
    textContent: etiqueta,
  });
  b.addEventListener('click', onClick);
  return b;
}

function textoEstado(estado: BillingStatus): string {
  if (estado.status === 'active') {
    return estado.current_period_end
      ? `suscripción activa hasta ${estado.current_period_end.slice(0, 10)}${estado.cancel_at_period_end ? ' (se cancela al vencer)' : ''}.`
      : 'suscripción activa.';
  }
  if (estado.trial_until) {
    return `en periodo de prueba hasta ${estado.trial_until.slice(0, 10)}.`;
  }
  return 'sin suscripción activa: los plugins funcionan con la prueba gratuita de cada equipo.';
}

function filaDispositivo(
  d: DeviceRow,
  avisar: (texto: string) => void,
  alRevocar: () => void,
  isStopped: () => boolean,
): HTMLElement {
  const fila = createEl('p', { className: 'vst-ayuda account-app__message licencia-fila' },
    createEl('span', { textContent: `${d.device_name} · ${d.os_info}` }),
  );
  fila.append(
    boton('revocar', `Revocar ${d.device_name}`, () => {
      void generatedFetcher(`/api/devices/${encodeURIComponent(d.id)}`, { method: 'DELETE' })
        .then(() => {
          if (!isStopped()) alRevocar();
        })
        .catch(() => avisar('no se pudo revocar el dispositivo.'));
    }),
  );
  return fila;
}

function filaDescarga(plugin: PluginRow, isStopped: () => boolean): HTMLElement {
  const fila = createEl('p', { className: 'vst-ayuda account-app__message licencia-fila' },
    createEl('span', { textContent: `${plugin.name} ${plugin.latest_version}` }),
  );
  const enlace = createEl('a', {
    className: 'boton boton-con-icono account-app__action',
    textContent: 'descargar',
  });
  fila.append(enlace);
  void getJson<LatestRelease>(
    `/api/releases/latest?plugin=${encodeURIComponent(plugin.slug)}&os=win-x64`,
  )
    .then((latest) => {
      if (isStopped()) return;
      const url =
        latest.download_url ??
        (latest.artifact ? `/api/plugins/downloads/${latest.artifact.id}` : null);
      if (url) enlace.setAttribute('href', url);
      else enlace.remove();
    })
    .catch(() => {
      if (!isStopped()) enlace.remove();
    });
  return fila;
}

interface PanelCtx {
  element: HTMLElement;
  avisar: (texto: string) => void;
  isStopped: () => boolean;
  rerender: () => void;
}

async function cargarPanel(ctx: PanelCtx): Promise<void> {
  const [estado, dispositivos, catalogo] = await Promise.all([
    getJson<BillingStatus>('/api/billing/status'),
    getJson<{ devices: DeviceRow[]; max_devices: number }>('/api/devices'),
    getJson<{ plugins: PluginRow[] }>('/api/plugins'),
  ]);
  if (ctx.isStopped()) return;
  return montarSecciones(ctx, estado, dispositivos, catalogo);
}

function montarSecciones(
  ctx: PanelCtx,
  estado: BillingStatus,
  dispositivos: { devices: DeviceRow[]; max_devices: number },
  catalogo: { plugins: PluginRow[] },
): void {
  const { element, avisar, isStopped, rerender } = ctx;
  const status = element.querySelector('[data-lic-status]');
  if (status) status.textContent = textoEstado(estado);
  const actions = element.querySelector('[data-lic-actions]');
  actions?.append(
    boton('suscribirse', 'Suscribirse con Stripe', () => {
      void abrirCheckoutEmbebido(() => rerender());
    }),
    boton('gestionar', 'Gestionar suscripción en Stripe', () => {
      void postJson<{ url: string }>('/api/billing/portal', {})
        .then((r) => {
          window.location.href = r.url;
        })
        .catch(() => avisar('todavía no hay suscripción que gestionar.'));
    }),
  );
  const tituloDispositivos = createEl('p', {
    className: 'account-app__message',
    textContent: `dispositivos (${dispositivos.devices.length}/${dispositivos.max_devices})`,
  });
  const devicesBox = createEl('div', {}, tituloDispositivos);
  for (const d of dispositivos.devices) {
    devicesBox.append(filaDispositivo(d, avisar, rerender, isStopped));
  }
  element.querySelector('[data-lic-devices]')?.append(devicesBox);
  /* Sin plugins descargables no se monta la caja: un div vacio sumaba su
   * gap y dejaba hueco de mas al final del panel. */
  const descargables = catalogo.plugins.filter((plugin) => plugin.latest_version);
  if (descargables.length > 0) {
    const downloadsBox = createEl('div');
    for (const plugin of descargables) downloadsBox.append(filaDescarga(plugin, isStopped));
    element.querySelector('[data-lic-downloads]')?.append(downloadsBox);
  }
}

interface CheckoutEmbebidoStripe {
  mount: (el: HTMLElement) => void;
  destroy?: () => void;
}

interface OpcionesCheckoutEmbebido {
  clientSecret: string;
  onComplete: () => void;
}

interface StripeEmbebido {
  createEmbeddedCheckoutPage?: (o: OpcionesCheckoutEmbebido) => Promise<CheckoutEmbebidoStripe>;
  initEmbeddedCheckout?: (o: OpcionesCheckoutEmbebido) => Promise<CheckoutEmbebidoStripe>;
}

let stripeJsCargado: Promise<void> | null = null;

/** Carga Stripe.js una sola vez: el formulario de tarjeta lo dibuja Stripe en un iframe dentro del modal. */
function cargarStripeJs(): Promise<void> {
  stripeJsCargado ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://js.stripe.com/v3/';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('stripe-js no cargó'));
    document.head.appendChild(s);
  });
  return stripeJsCargado;
}

/** Modal nativo de Stripe (como el de Nakomi): el checkout embebido se monta en un ancla estrecha (480 px) sobre un velo mínimo sin marco nuestro, y Stripe presenta su propio modal a pantalla completa; si no salta el modal, el ancla queda en línea y el velo desplaza. Al completarse se destruye la instancia, se quita el montaje y se refresca el panel. */
export async function abrirCheckoutEmbebido(alCompletar?: () => void): Promise<void> {
  const montaje = createEl('div');
  montaje.style.cssText =
    'position:fixed;inset:0;z-index:3000;overflow-y:auto;background:rgba(20,16,12,0.45);display:flex;justify-content:center;align-items:flex-start;padding:24px 12px;box-sizing:border-box;';
  const ancla = createEl('div');
  ancla.style.cssText = 'width:min(480px,100%);';
  montaje.append(ancla);
  document.body.append(montaje);
  let checkout: CheckoutEmbebidoStripe | undefined;
  try {
    const [r] = await Promise.all([
      postJson<{ client_secret: string; publishable_key: string }>('/api/billing/checkout-embedded', {}),
      cargarStripeJs(),
    ]);
    const StripeCtor = (window as unknown as { Stripe?: (pk: string) => StripeEmbebido }).Stripe;
    if (!StripeCtor) throw new Error('stripe-js no cargó');
    const stripe = StripeCtor(r.publishable_key);
    const opciones: OpcionesCheckoutEmbebido = {
      clientSecret: r.client_secret,
      onComplete: () => {
        checkout?.destroy?.();
        montaje.remove();
        alCompletar?.();
      },
    };
    /* Stripe renombró initEmbeddedCheckout a createEmbeddedCheckoutPage en 2026 y la forma vieja lanza IntegrationError. */
    checkout = stripe.createEmbeddedCheckoutPage
      ? await stripe.createEmbeddedCheckoutPage(opciones)
      : await stripe.initEmbeddedCheckout?.(opciones);
    if (!checkout) throw new Error('stripe.js sin checkout embebido');
    checkout.mount(ancla);
  } catch (e) {
    console.error('checkout embebido', e);
    montaje.remove();
    const { createModal } = await import('../../../components/ui/modal');
    createModal({
      titulo: 'suscripción wandori — 10 $/mes',
      contenido: createEl('p', {
        className: 'account-app__message',
        textContent: 'no se pudo abrir el pago; entra en tu cuenta, confirma tu correo y inténtalo de nuevo.',
      }),
      ancho: '480px',
    });
  }
}

export function createLicensingPanel(): { element: HTMLElement; destroy: () => void } {
  const element = createEl('div', { className: 'licensing-panel' });
  let stopped = false;
  const feedback = createEl('p', {
    className: 'account-app__feedback',
    role: 'status',
    textContent: '',
  });
  feedback.hidden = true;
  const ctx: PanelCtx = {
    element,
    avisar: (texto) => {
      feedback.textContent = texto;
      feedback.hidden = false;
    },
    isStopped: () => stopped,
    rerender: () => {
      void render();
    },
  };
  async function render(): Promise<void> {
    element.replaceChildren(
      createEl('h2', { className: 'preferences-conflict__title', textContent: 'plugins y suscripción' }),
      createEl('p', {
        className: 'account-app__message',
        role: 'status',
        textContent: 'cargando…',
        'data-lic-status': '',
      }),
      createEl('div', { className: 'account-app__actions', 'data-lic-actions': '' }),
      feedback,
      createEl('div', { 'data-lic-devices': '' }),
      createEl('div', { 'data-lic-downloads': '' }),
    );
    try {
      await cargarPanel(ctx);
    } catch {
      if (!stopped) {
        const status = element.querySelector('[data-lic-status]');
        if (status) status.textContent = 'no se pudo leer la suscripción.';
      }
    }
  }
  void render();
  return {
    element,
    destroy: () => {
      stopped = true;
      element.replaceChildren();
    },
  };
}