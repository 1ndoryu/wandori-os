/* Test de regresión H5: el panel de control no reconstruye su DOM en cada
 * cambio de apariencia; el slider conserva nodo y foco durante input. */

import { beforeEach, describe, expect, it } from 'vitest';
import { createControlPanel } from './control-panel';
import { setAppearanceField } from '../runtime/sync/appearance-store';

beforeEach(() => {
  setAppearanceField('scale', 1, 'sync');
  document.body.replaceChildren();
});

describe('createControlPanel', () => {
  it('conserva el nodo y el foco del slider de escala tras un input', () => {
    const view = createControlPanel();
    document.body.appendChild(view.element);

    const label = [...view.element.querySelectorAll('label.campo-etiqueta')]
      .find((l) => l.textContent === 'escala');
    expect(label?.getAttribute('for')).toBeTruthy();
    const slider = document.getElementById(label!.getAttribute('for')!) as HTMLInputElement;
    expect(slider?.type).toBe('range');

    slider.focus();
    expect(document.activeElement).toBe(slider);
    slider.value = '110';
    slider.dispatchEvent(new Event('input', { bubbles: true }));

    expect(document.getElementById(label!.getAttribute('for')!)).toBe(slider);
    expect(slider.isConnected).toBe(true);
    expect(document.activeElement).toBe(slider);
    const field = slider.closest('.campo');
    expect(field?.querySelector('.slider-valor')?.textContent).toBe('110%');
    view.destroy();
  });

  it('actualiza aria-pressed de los segmentados sin reemplazar sus botones', () => {
    const view = createControlPanel();
    document.body.appendChild(view.element);
    const grupo = view.element.querySelector('[aria-label="Seleccionar fuente"]');
    const botones = [...grupo!.querySelectorAll<HTMLButtonElement>('button')];
    botones[0]?.click();
    setAppearanceField('font', 'mono', 'sync');
    expect(grupo?.querySelectorAll('button')[0]).toBe(botones[0]);
    const mono = botones.find((b) => b.textContent === 'mono');
    expect(mono?.getAttribute('aria-pressed')).toBe('true');
    expect(botones[0]?.getAttribute('aria-pressed')).toBe('false');
    setAppearanceField('font', 'system', 'sync');
    view.destroy();
  });

  it('destroy corta las suscripciones (cambios posteriores no tocan el DOM)', () => {
    const view = createControlPanel();
    document.body.appendChild(view.element);
    const valor = view.element.querySelector('.preferences-panel__valor');
    view.destroy();
    setAppearanceField('font', 'sans', 'sync');
    expect(view.element.querySelector('.preferences-panel__valor')).toBe(valor);
    setAppearanceField('font', 'system', 'sync');
  });
});
