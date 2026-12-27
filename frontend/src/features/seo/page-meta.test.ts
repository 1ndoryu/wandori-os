import { describe, expect, it } from 'vitest';
import { metaForPath } from './page-meta';

describe('page-meta rutas públicas [297A-17]', () => {
  it('mapea el escritorio (root) con título propio', () => {
    expect(metaForPath('/')?.title).toBe('escritorio');
    expect(metaForPath('')?.title).toBe('escritorio');
  });

  it('mapea login y verify-email', () => {
    expect(metaForPath('/login')?.title).toContain('cuenta');
    expect(metaForPath('/verify-email')?.title).toBe('verificar correo');
  });

  it('mapea checkout success/cancel', () => {
    expect(metaForPath('/checkout/success')?.title).toBe('pedido realizado');
    expect(metaForPath('/checkout/cancel')?.title).toBe('pedido cancelado');
  });

  it('mapea las ventanas de programa (task, VST y Navegador) a su título', () => {
    expect(metaForPath('/task')?.title).toBe('Task');
    expect(metaForPath('/replica')?.title).toBe('replica');
    expect(metaForPath('/gramo')?.title).toBe('gramo');
    expect(metaForPath('/separador')?.title).toBe('separador');
    expect(metaForPath('/pulso')?.title).toBe('pulso');
    expect(metaForPath('/navegador')?.title).toBe('navegador');
  });

  it('pulso tiene meta indexable y no cae en el 404 noindex', () => {
    const meta = metaForPath('/pulso');
    expect(meta?.title).not.toBe('página no encontrada');
    expect(meta?.robots).toBeUndefined();
    expect(meta?.description).toContain('pulso');
  });

  it('deja las rutas de contenido sin meta propia (las cubren sus páginas)', () => {
    expect(metaForPath('/article/mi-post')).toBeNull();
    expect(metaForPath('/about')).toBeNull();
    expect(metaForPath('/gallery')).toBeNull();
    expect(metaForPath('/projects')).toBeNull();
  });
});
