/* wandori.os — Input Component
 * Campo de entrada minimalista. Solo borde inferior 1px.
 * La etiqueta se asocia al input con for/id para que el nombre accesible y el
 * clic sobre la etiqueta funcionen aunque el CSS la oculte visualmente. */

import { createEl } from '../../utils/dom';

export interface InputOptions {
  label?: string;
  type?: string;
  placeholder?: string;
  value?: string;
  required?: boolean;
  error?: string;
  /** Nombre accesible cuando no hay etiqueta visible. */
  ariaLabel?: string;
  onInput?: (value: string) => void;
}

let inputSeq = 0;

export function createInput(options: InputOptions): HTMLElement {
  const { label, type = 'text', placeholder, value = '', required, error, ariaLabel, onInput } = options;
  const id = 'campo-' + (++inputSeq);

  const children: (string | HTMLElement)[] = [];

  if (label) {
    children.push(createEl('label', { className: 'campo-etiqueta', htmlFor: id, textContent: label }));
  }

  const entrada = createEl('input', {
    className: 'campo-entrada',
    id,
    type,
    value,
    'data-transient': type === 'password' || type === 'file' ? 'false' : 'true',
  });
  if (placeholder) entrada.placeholder = placeholder;
  if (required) entrada.required = true;
  if (ariaLabel) entrada.setAttribute('aria-label', ariaLabel);

  entrada.addEventListener('input', () => { onInput?.(entrada.value); });

  children.push(entrada);

  if (error) {
    const errorId = id + '-error';
    entrada.setAttribute('aria-invalid', 'true');
    entrada.setAttribute('aria-describedby', errorId);
    children.push(createEl('span', { id: errorId, className: 'campo-mensaje-error', textContent: error }));
  }

  return createEl('div', { className: 'campo' + (error ? ' campo-error' : '') }, ...children);
}
