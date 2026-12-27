/* wandori.os — Checkbox con marca Mac 1-Bit
 * Mantiene el input nativo (accesible y testeable) oculto tras una caja con
 * borde del tema; la marca es el icono Check del conjunto activo, que en
 * Mac 1-Bit se dibuja con rectángulos de píxel (crearIcono). */

import { Check } from 'lucide';
import { crearIcono } from './icons/crear-icono';
import { createEl } from '../../utils/dom';

export interface CheckboxMac {
  readonly label: HTMLLabelElement;
  readonly input: HTMLInputElement;
}

export function createCheckboxMac(
  texto: string,
  marcado: boolean,
  onChange: (marcado: boolean) => void,
): CheckboxMac {
  const input = createEl('input', { type: 'checkbox' });
  input.checked = marcado;
  input.addEventListener('change', () => onChange(input.checked));
  const marca = createEl('span', { className: 'checkbox-personalizado__marca' }, crearIcono(Check, 16));
  const label = createEl('label', { className: 'checkbox-personalizado' },
    input,
    marca,
    createEl('span', { className: 'checkbox-personalizado__texto', textContent: texto }),
  );
  return { label, input };
}
