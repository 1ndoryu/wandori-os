/* wandori.os — Textarea Component
 * Area de texto minimalista. B&W.
 * La etiqueta se asocia con for/id para que el nombre accesible y el clic
 * sobre la etiqueta funcionen en formularios y editores. */

import { createEl } from '../../utils/dom';

export interface TextareaOptions {
  label?: string;
  placeholder?: string;
  value?: string;
  rows?: number;
  /** Nombre accesible cuando no hay etiqueta visible. */
  ariaLabel?: string;
  onInput?: (value: string) => void;
}

let textareaSeq = 0;

export function createTextarea(options: TextareaOptions): HTMLElement {
  const { label, placeholder, value = '', rows = 5, ariaLabel, onInput } = options;
  const id = 'campo-texto-' + (++textareaSeq);

  const children: (string | HTMLElement)[] = [];

  if (label) {
    children.push(createEl('label', { className: 'campo-etiqueta', htmlFor: id, textContent: label }));
  }

  const textarea = createEl('textarea', {
    className: 'campo-textarea',
    id,
    value,
    rows: String(rows),
    'data-transient': 'true',
    'aria-label': ariaLabel,
  });
  if (placeholder) textarea.placeholder = placeholder;

  textarea.addEventListener('input', () => { onInput?.(textarea.value); });

  children.push(textarea);

  return createEl('div', { className: 'campo' }, ...children);
}
