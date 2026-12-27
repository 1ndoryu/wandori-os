/* wandori.os — SizeSlider (UI atómica)
 * Slider de tamaño con etiqueta y valor en vivo.
 * [297A-29 F1] Extraído del panel legacy: al retirar la configuración de
 * fuentes, el slider queda como componente reutilizable del sistema (perfil,
 * redes y futuros paneles). La etiqueta se asocia al rango con for/id. */

import { createEl } from '../../utils/dom';

let sliderSeq = 0;

export function createSizeSlider(
  label: string,
  min: number,
  max: number,
  value: number,
  onChange: (v: number) => void,
  suffix = 'px',
  step?: number,
): HTMLElement {
  const id = 'slider-' + (++sliderSeq);
  const etiqueta = createEl('label', { className: 'campo-etiqueta', htmlFor: id, textContent: label });
  const valor = createEl('span', { className: 'slider-valor', textContent: `${value}${suffix}` });
  const header = createEl('div', { className: 'slider-header' }, etiqueta, valor);

  const input = createEl('input', {
    type: 'range',
    className: 'slider-input',
    id,
    min: String(min),
    max: String(max),
  });
  input.value = String(value);
  if (step !== undefined) input.step = String(step);

  input.addEventListener('input', () => {
    const v = Number(input.value);
    valor.textContent = `${v}${suffix}`;
    onChange(v);
  });

  return createEl('div', { className: 'campo' }, header, input);
}

/** Actualiza valor y texto de un slider ya montado sin reemplazar su nodo
 * (conserva foco y arrastre durante cambios reactivos). */
export function setSizeSliderValue(container: HTMLElement, value: number, suffix = 'px'): void {
  const input = container.querySelector<HTMLInputElement>('input[type="range"]');
  const valor = container.querySelector<HTMLElement>('.slider-valor');
  if (input && input.value !== String(value)) input.value = String(value);
  if (valor) valor.textContent = `${value}${suffix}`;
}
