/* wandori.os — Licensing Panel
 * [UNIF-2026-12-24] Suscripcion, dispositivos y descargas VST dentro de la
 * ventana Cuenta. Habla con /api/billing/*, /api/devices y el catalogo
 * /api/plugins + /api/releases/latest del trasplante de licencias. */

import { createEl } from '../../../utils/dom';
import { generatedFetcher, unwrapGeneratedResponse, type GeneratedResponse } from '../../../api/client';
import { getAdminPlugins } from '../../visibility/api';
import { aplicarAtributosVisibilidad } from '../../visibility/insignia';
import { enlazarMenuVisibilidad } from '../../visibility/menu';
import { esAdminActual, modoVisibilidadStore, suscribirVisibilidad } from '../../visibility/store';
import type { EstadoVisibilidad } from '../../visibility/registro';

interface BillingStatus {
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  trial_until: string | null;
  trial_activa?: boolean;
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
  status?: string;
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
  return estado.trial_activa === false
    ? 'sin suscripción activa: suscríbete para descargar y activar los plugins.'
    : 'sin suscripción activa: los plugins funcionan con la prueba gratuita de cada equipo.';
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

function filaDescarga(plugin: PluginRow, isStopped: () => boolean, modo = false): HTMLElement {
  const fila = createEl('p', { className: 'vst-ayuda account-app__message licencia-fila' },
    createEl('span', { textContent: `${plugin.name} ${plugin.latest_version}` }),
  );
  if (modo) {
    const estado: EstadoVisibilidad = plugin.status === 'hidden' ? 'privado' : 'publico';
    fila.classList.add('visibilidad-ancla');
    aplicarAtributosVisibilidad(fila, 'plugin', plugin.slug, estado);
    enlazarMenuVisibilidad(fila, () => ({
      kind: 'plugin',
      key: plugin.slug,
      title: plugin.name,
      estado,
      esPublico: estado === 'publico',
    }));
  }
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

async function cargarPluginsDelPanel(modo: boolean): Promise<readonly PluginRow[]> {
  if (modo) return getAdminPlugins();
  const respuesta = await getJson<{ plugins: PluginRow[] }>('/api/plugins');
  return respuesta.plugins;
}

async function cargarPanel(ctx: PanelCtx): Promise<void> {
  const modo = esAdminActual() && modoVisibilidadStore.get();
  const [estado, dispositivos, plugins] = await Promise.all([
    getJson<BillingStatus>('/api/billing/status'),
    getJson<{ devices: DeviceRow[]; max_devices: number }>('/api/devices'),
    cargarPluginsDelPanel(modo),
  ]);
  if (ctx.isStopped()) return;
  return montarSecciones(ctx, estado, dispositivos, { plugins }, modo);
}

function montarSecciones(
  ctx: PanelCtx,
  estado: BillingStatus,
  dispositivos: { devices: DeviceRow[]; max_devices: number },
  catalogo: { plugins: readonly PluginRow[] },
  modo = false,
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
    for (const plugin of descargables) downloadsBox.append(filaDescarga(plugin, isStopped, modo));
    element.querySelector('[data-lic-downloads]')?.append(downloadsBox);
  }
}

interface PaymentElementStripe {
  mount: (el: HTMLElement) => void;
  unmount?: () => void;
}

interface StripeElements {
  create: (tipo: 'payment') => PaymentElementStripe;
}

interface StripeEmbebido {
  elements: (o: { clientSecret: string; appearance: { theme: string } }) => StripeElements;
  confirmPayment: (o: {
    elements: StripeElements;
    confirmParams: { return_url: string };
    redirect: string;
  }) => Promise<{ error?: { message?: string } }>;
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

/** Modal de pago corto tipo Nakomi: Payment Element dentro de una tarjeta centrada (480 px, alto de pantalla, scroll interior); clic fuera de la tarjeta o Escape lo cierra. Al completarse se desmonta el elemento, se quita el montaje y se refresca el panel; el webhook activa la suscripción. */
export async function abrirCheckoutEmbebido(alCompletar?: () => void): Promise<void> {
  const montaje = createEl('div');
  montaje.style.cssText =
    'position:fixed;inset:0;z-index:3000;background:rgba(20,16,12,0.55);display:flex;justify-content:center;align-items:center;padding:20px;box-sizing:border-box;';
  const ancla = createEl('div');
  ancla.style.cssText =
    'width:min(480px,100%);max-height:calc(100vh - 40px);overflow-y:auto;background:#ffffff;color:#111111;border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,0.45);padding:20px;box-sizing:border-box;';
  const tituloPago = createEl('p', { textContent: 'Suscripción Wandori — 10 $/mes' });
  tituloPago.style.cssText = 'font-weight:700;font-size:18px;margin:0 0 14px;';
  const aviso = createEl('p', { className: 'account-app__message', textContent: 'preparando el pago…' });
  const montajePago = createEl('div');
  const errorPago = createEl('p', { className: 'account-app__message', role: 'alert' });
  errorPago.hidden = true;
  errorPago.style.cssText = 'color:#b3261e;margin:12px 0 0;';
  const botonPagar = createEl('button', { type: 'button', className: 'boton', textContent: 'Pagar ahora' });
  botonPagar.disabled = true;
  botonPagar.style.cssText = 'width:100%;margin-top:14px;';
  ancla.append(tituloPago, aviso, montajePago, errorPago, botonPagar);
  montaje.append(ancla);
  document.body.append(montaje);
  let paymentEl: PaymentElementStripe | undefined;
  const alTecla = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cerrarCheckout();
  };
  const cerrarCheckout = () => {
    paymentEl?.unmount?.();
    document.removeEventListener('keydown', alTecla);
    montaje.remove();
  };
  montaje.addEventListener('click', (e) => {
    if (e.target === montaje) cerrarCheckout();
  });
  document.addEventListener('keydown', alTecla);
  try {
    const [r] = await Promise.all([
      postJson<{ client_secret: string; publishable_key: string }>('/api/billing/checkout-embedded', {}),
      cargarStripeJs(),
    ]);
    const StripeCtor = (window as unknown as { Stripe?: (pk: string) => StripeEmbebido }).Stripe;
    if (!StripeCtor) throw new Error('stripe-js no cargó');
    const stripe = StripeCtor(r.publishable_key);
    const elements = stripe.elements({
      clientSecret: r.client_secret,
      appearance: { theme: 'stripe' },
    });
    paymentEl = elements.create('payment');
    paymentEl.mount(montajePago);
    aviso.hidden = true;
    botonPagar.disabled = false;
    botonPagar.addEventListener('click', async () => {
      botonPagar.disabled = true;
      botonPagar.textContent = 'Procesando…';
      errorPago.hidden = true;
      const { error } = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: `${window.location.origin}/login?checkout=ok` },
        redirect: 'if_required',
      });
      if (error) {
        errorPago.textContent = error.message ?? 'No se pudo procesar el pago.';
        errorPago.hidden = false;
        botonPagar.disabled = false;
        botonPagar.textContent = 'Pagar ahora';
        return;
      }
      cerrarCheckout();
      alCompletar?.();
    });
  } catch (e) {
    console.error('checkout embebido', e);
    cerrarCheckout();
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
  const dejarVisibilidad = suscribirVisibilidad(() => {
    if (!stopped) void render();
  });
  return {
    element,
    destroy: () => {
      stopped = true;
      dejarVisibilidad();
      element.replaceChildren();
    },
  };
}