/* [VSTREP F3] Teardown del host de VST: al cerrar, el iframe se vacia a
 * about:blank tras avisar `wandori:cerrar` y destroy es idempotente. */
import { describe, expect, it, vi } from 'vitest';
import { cerrarIframeVst, crearVistaVst } from './vst-host';
import { authStore } from '../../store';

function ctxConSeñal() {
  const controller = new AbortController();
  return { controller, ctx: { signal: controller.signal } };
}

describe('crearVistaVst', () => {
  it('apunta el iframe a /vst/<id>/ con la marca wandori=1, sin sandbox', () => {
    const { ctx } = ctxConSeñal();
    const vista = crearVistaVst(ctx, { id: 'replica', titulo: 'Réplica' });
    const iframe = vista.element.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('src')).toContain('/vst/replica/');
    expect(iframe?.getAttribute('src')).toContain('wandori=1');
    expect(iframe?.hasAttribute('sandbox')).toBe(false);
    vista.destroy?.();
  });

  it('destroy vacia el src a about:blank y es idempotente', () => {
    const { ctx } = ctxConSeñal();
    const vista = crearVistaVst(ctx, { id: 'replica' });
    document.body.appendChild(vista.element);
    const iframe = vista.element.querySelector('iframe') as HTMLIFrameElement;
    vista.destroy?.();
    expect(iframe.src).toContain('about:blank');
    expect(document.body.contains(iframe)).toBe(false);
    expect(() => vista.destroy?.()).not.toThrow();
    document.body.innerHTML = '';
  });

  it('el abort de ctx.signal tambien cierra el iframe', () => {
    const { controller, ctx } = ctxConSeñal();
    const vista = crearVistaVst(ctx, { id: 'replica' });
    const iframe = vista.element.querySelector('iframe') as HTMLIFrameElement;
    controller.abort();
    expect(iframe.src).toContain('about:blank');
    expect(() => vista.destroy?.()).not.toThrow();
  });

  it('cerrarIframeVst sobre un iframe suelto deja about:blank', () => {
    const iframe = document.createElement('iframe');
    iframe.src = '/vst/replica/';
    cerrarIframeVst(iframe);
    expect(iframe.src).toContain('about:blank');
  });

  it('con sesionProyecto envia wandori:sesion al cargar y al cambiar la cuenta; sin cuenta va null', () => {
    authStore.set({ isAuthenticated: true, userId: 'u1', userEmail: 'maria@example.com', capability: 'authenticated' }, 'sync');
    const { ctx } = ctxConSeñal();
    const vista = crearVistaVst(ctx, { id: 'task', sesionProyecto: true });
    document.body.appendChild(vista.element);
    const iframe = vista.element.querySelector('iframe') as HTMLIFrameElement;
    const espia = vi.spyOn(iframe.contentWindow as Window, 'postMessage');
    iframe.dispatchEvent(new Event('load'));
    expect(espia).toHaveBeenCalledWith({ tipo: 'wandori:sesion', cuenta: 'maria@example.com', nombre: 'maria' }, expect.any(String));
    espia.mockClear();
    authStore.set({ isAuthenticated: false, userId: null, userEmail: null, capability: 'public' }, 'sync');
    expect(espia).toHaveBeenCalledWith({ tipo: 'wandori:sesion', cuenta: null, nombre: null }, expect.any(String));
    espia.mockRestore();
    vista.destroy?.();
    document.body.innerHTML = '';
  });

  it('sin sesionProyecto no envia nada de sesion al cargar', () => {
    const { ctx } = ctxConSeñal();
    const vista = crearVistaVst(ctx, { id: 'replica' });
    document.body.appendChild(vista.element);
    const iframe = vista.element.querySelector('iframe') as HTMLIFrameElement;
    const espia = vi.spyOn(iframe.contentWindow as Window, 'postMessage');
    iframe.dispatchEvent(new Event('load'));
    const sesiones = espia.mock.calls.filter((c) => (c[0] as { tipo?: string })?.tipo === 'wandori:sesion');
    expect(sesiones).toHaveLength(0);
    espia.mockRestore();
    vista.destroy?.();
    document.body.innerHTML = '';
  });

  it('redimensionable pone tiradores en los ocho bordes; sin la opcion, ninguno', () => {
    const { ctx } = ctxConSeñal();
    const vista = crearVistaVst(ctx, { id: 'task', redimensionable: true });
    const agarres = vista.element.querySelectorAll('.vst-host__agarre');
    expect(agarres).toHaveLength(8);
    expect(vista.element.querySelector('.vst-host__agarre--se')).not.toBeNull();
    vista.destroy?.();
    expect(vista.element.querySelectorAll('.vst-host__agarre')).toHaveLength(0);
    const { ctx: ctx2 } = ctxConSeñal();
    const vista2 = crearVistaVst(ctx2, { id: 'task' });
    expect(vista2.element.querySelectorAll('.vst-host__agarre')).toHaveLength(0);
    vista2.destroy?.();
  });

  it('id invalido muestra error y no crea iframe', () => {
    const { ctx } = ctxConSeñal();
    const vista = crearVistaVst(ctx, { id: '../fuera' });
    expect(vista.element.querySelector('iframe')).toBeNull();
    expect(vista.element.textContent).toContain('invalido');
  });
});