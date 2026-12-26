import { describe, expect, it, vi } from 'vitest';
import { montarPanel3d, CONFIG_3D_DEFECTO } from './panel-3d';

describe('panel-3d temporal', () => {
  it('un deslizador emite la config convertida al motor', () => {
    const aplicar = vi.fn();
    const panel = montarPanel3d(document.body, aplicar);
    const rango = panelRef('input[aria-label="Entorno"]');
    rango.value = '2';
    rango.dispatchEvent(new Event('input'));

    expect(aplicar).toHaveBeenCalledWith(expect.objectContaining({ reflejo: 2 }));
    expect(panel.obtener().reflejo).toBe(2);
    panel.destroy();
    document.body.innerHTML = '';
  });

  it('el color de letras de perillas se emite como color CSS', () => {
    const aplicar = vi.fn();
    const panel = montarPanel3d(document.body, aplicar);
    const color = panelRef('input[aria-label="Letras perillas"]');
    color.value = '#ff0000';
    color.dispatchEvent(new Event('input'));

    expect(aplicar).toHaveBeenCalledWith(expect.objectContaining({ contrasteLetras: '#ff0000' }));
    expect(panel.obtener().contrasteLetras).toBe('#ff0000');
    panel.destroy();
    document.body.innerHTML = '';
  });

  it('el contraste de escena se emite al motor', () => {
    const aplicar = vi.fn();
    const panel = montarPanel3d(document.body, aplicar);
    const rango = panelRef('input[aria-label="Contraste escena"]');
    rango.value = '1.8';
    rango.dispatchEvent(new Event('input'));

    expect(aplicar).toHaveBeenCalledWith(expect.objectContaining({ contrasteEscena: 1.8 }));
    panel.destroy();
    document.body.innerHTML = '';
  });

  it('el blanco del VST se emite como color CSS', () => {
    const aplicar = vi.fn();
    const panel = montarPanel3d(document.body, aplicar);
    const color = panelRef('input[aria-label="Blanco VST"]');
    color.value = '#dbeafe';
    color.dispatchEvent(new Event('input'));

    expect(aplicar).toHaveBeenCalledWith(expect.objectContaining({ blancoVst: '#dbeafe' }));
    panel.destroy();
    document.body.innerHTML = '';
  });

  it('restablecer vuelve a la configuración por defecto', () => {
    const aplicar = vi.fn();
    const panel = montarPanel3d(document.body, aplicar);
    const rango = panelRef('input[aria-label="Rugosidad"]');
    rango.value = '0.7';
    rango.dispatchEvent(new Event('input'));
    botonCon('Restablecer')?.click();

    expect(panel.obtener()).toEqual(CONFIG_3D_DEFECTO);
    expect(aplicar).toHaveBeenLastCalledWith(expect.objectContaining({ rugosidad: CONFIG_3D_DEFECTO.rugosidad }));
    panel.destroy();
    document.body.innerHTML = '';
  });
});

function panelRef(selector: string): HTMLInputElement {
  const el = document.body.querySelector<HTMLInputElement>(selector);
  if (!el) throw new Error('no encontrado: ' + selector);
  return el;
}

function botonCon(texto: string): HTMLButtonElement | null {
  return [...document.body.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === texto) ?? null;
}
