/* wandori.os — Autorizar plugin (PKCE)
 * [UNIF-2026-12-24] Destino de la URL que abre plugin-base
 * (`{base}/auth/plugin?port=<p>&state=<s>&challenge=<c>&machine=<m>&device=<n>`):
 * con sesion verificada pide POST /api/auth/plugin/authorize y redirige a
 * http://127.0.0.1:<port>/callback?code=...&state=... para que el VST canjee
 * el codigo. Sin sesion incrusta la vista Cuenta (login/registro/TOTP) y al
 * autenticarse ofrece la autorizacion sin perder los parametros PKCE. */

import { createEl } from '../utils/dom';
import { marcarEstiloVst } from '../core/vst';
import { authStore } from '../store';
import { mountAccountView } from '../features/runtime/apps/account-view';
import { generatedFetcher, unwrapGeneratedResponse, type GeneratedResponse } from '../api/client';
import type { MountedView, RenderContext } from '../core/lifecycle';

interface PluginAuthParams {
  port: number;
  state: string;
  challenge: string;
  machine: string;
  device: string;
}

function leerParametros(): PluginAuthParams | null {
  const q = new URLSearchParams(window.location.search);
  const port = Number(q.get('port') ?? '');
  const state = q.get('state') ?? '';
  const challenge = q.get('challenge') ?? '';
  const machine = q.get('machine') ?? '';
  const device = q.get('device') ?? '';
  const valido =
    Number.isInteger(port) &&
    port >= 1 &&
    port <= 65535 &&
    state.length > 0 &&
    challenge.length > 0 &&
    machine.length === 64;
  return valido ? { port, state, challenge, machine, device } : null;
}

async function autorizarPlugin(params: PluginAuthParams, mensaje: (texto: string) => void): Promise<void> {
  try {
    const respuesta = await generatedFetcher<GeneratedResponse<{ code: string }>>(
      '/api/auth/plugin/authorize',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          machine_hash: params.machine,
          device_name: params.device || 'Este equipo',
          os_info: 'web',
          code_challenge: params.challenge,
        }),
      },
    );
    const datos = unwrapGeneratedResponse<{ code: string }>(respuesta, [200]);
    const destino = new URL(`http://127.0.0.1:${params.port}/callback`);
    destino.searchParams.set('code', datos.code);
    destino.searchParams.set('state', params.state);
    window.location.href = destino.toString();
  } catch {
    mensaje(
      'no se pudo autorizar el plugin. revisa que tu correo este verificado y que queden dispositivos disponibles.',
    );
  }
}

function vistaAutorizada(
  container: HTMLElement,
  title: HTMLElement,
  params: PluginAuthParams,
  autorizar: () => Promise<void>,
): void {
  const texto = createEl('p', {
    className: 'account-app__message',
    textContent: params.device
      ? `autoriza ${params.device} para usar tu suscripcion o prueba.`
      : 'autoriza este equipo para usar tu suscripcion o prueba.',
  });
  const boton = createEl('button', {
    type: 'button',
    className: 'boton boton-con-icono account-app__submit',
    'aria-label': 'Autorizar plugin',
    textContent: 'autorizar y volver al plugin',
  });
  boton.addEventListener('click', () => {
    void autorizar();
  });
  container.append(title, texto, boton);
}

export function renderAuthPlugin(ctx: RenderContext): HTMLElement {
  const container = marcarEstiloVst(createEl('section', {
    className: 'account-app',
    ariaLabel: 'Autorizar plugin',
  }));
  const params = leerParametros();
  const title = createEl('h1', {
    className: 'account-app__title',
    textContent: 'autorizar plugin',
  });
  const feedback = createEl('p', {
    className: 'account-app__feedback',
    role: 'status',
    textContent: '',
  });
  feedback.hidden = true;

  if (!params) {
    feedback.textContent =
      'enlace incompleto o invalido: falta algun parametro de autorizacion del plugin.';
    feedback.hidden = false;
    container.append(title, feedback);
    return container;
  }

  const mensaje = (texto: string): void => {
    feedback.textContent = texto;
    feedback.hidden = false;
  };

  const autorizar = (): Promise<void> => autorizarPlugin(params, mensaje);

  let cuenta: { view: MountedView; controller: AbortController } | null = null;
  const cerrarCuenta = (): void => {
    cuenta?.view.destroy?.();
    cuenta?.controller.abort();
    cuenta = null;
  };

  const render = (autenticado: boolean): void => {
    cerrarCuenta();
    container.replaceChildren(title, feedback);
    if (!autenticado) {
      const controller = new AbortController();
      const view = mountAccountView({ signal: controller.signal });
      cuenta = { view, controller };
      container.append(view.element);
      return;
    }
    vistaAutorizada(container, title, params, autorizar);
  };

  const stop = authStore.subscribe((estado) => render(estado.isAuthenticated));
  ctx.signal.addEventListener(
    'abort',
    () => {
      stop();
      cerrarCuenta();
      container.replaceChildren();
    },
    { once: true },
  );
  return container;
}