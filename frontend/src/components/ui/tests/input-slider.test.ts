import { describe, expect, it } from 'vitest';
import { createInput } from '../input';
import { createTextarea } from '../textarea';
import { createSelect } from '../select';
import { createCoverField } from '../cover-field';
import { createSizeSlider, setSizeSliderValue } from '../slider';

describe('createInput (etiqueta asociada)', () => {
  it('asocia label e input con for/id y respeta ariaLabel opcional', () => {
    const field = createInput({ label: 'correo', type: 'email', placeholder: 'tu@email.com' });
    const label = field.querySelector('label');
    const input = field.querySelector('input');
    expect(label?.textContent).toBe('correo');
    expect(label?.getAttribute('for')).toBeTruthy();
    expect(label?.getAttribute('for')).toBe(input?.id);

    const sinEtiqueta = createInput({ ariaLabel: 'buscar' });
    const inputSin = sinEtiqueta.querySelector('input');
    expect(inputSin?.getAttribute('aria-label')).toBe('buscar');
    expect(sinEtiqueta.querySelector('label')).toBeNull();
  });

  it('relaciona el error con el input mediante aria-describedby', () => {
    const field = createInput({ label: 'password', error: 'obligatorio' });
    const input = field.querySelector('input');
    const error = field.querySelector('.campo-mensaje-error');
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(input?.getAttribute('aria-describedby')).toBe(error?.id);
    expect(error?.id).toBeTruthy();
  });
});

describe('createSizeSlider (etiqueta asociada)', () => {
  it('asocia label y range con for/id y el label tiene texto', () => {
    const slider = createSizeSlider('escala', 85, 130, 100, () => {}, '%', 5);
    const label = slider.querySelector('label');
    const input = slider.querySelector('input[type="range"]');
    expect(label?.getAttribute('for')).toBe(input?.id);
    expect(input?.id).toBeTruthy();
  });

  it('setSizeSliderValue actualiza el valor sin reemplazar el nodo', () => {
    const slider = createSizeSlider('escala', 85, 130, 100, () => {}, '%', 5);
    const input = slider.querySelector('input[type="range"]') as HTMLInputElement;
    setSizeSliderValue(slider, 115, '%');
    expect(slider.querySelector('input[type="range"]')).toBe(input);
    expect(input.value).toBe('115');
    expect(slider.querySelector('.slider-valor')?.textContent).toBe('115%');
  });
});

describe('createTextarea (etiqueta asociada)', () => {
  it('asocia label y textarea con for/id y respeta ariaLabel opcional', () => {
    const field = createTextarea({ label: 'extracto', placeholder: 'resumen' });
    const label = field.querySelector('label');
    const textarea = field.querySelector('textarea');
    expect(label?.textContent).toBe('extracto');
    expect(label?.getAttribute('for')).toBeTruthy();
    expect(label?.getAttribute('for')).toBe(textarea?.id);

    const sinEtiqueta = createTextarea({ ariaLabel: 'notas' });
    expect(sinEtiqueta.querySelector('textarea')?.getAttribute('aria-label')).toBe('notas');
    expect(sinEtiqueta.querySelector('label')).toBeNull();
  });
});

describe('createSelect (etiqueta asociada)', () => {
  it('asocia label y boton con for/id y aria-labelledby', () => {
    const field = createSelect({
      label: 'estado',
      options: [{ value: 'draft', label: 'borrador' }, { value: 'published', label: 'publicado' }],
      value: 'draft',
    });
    const label = field.querySelector('label');
    const button = field.querySelector<HTMLButtonElement>('button.campo-select');
    expect(label?.getAttribute('for')).toBe(button?.id);
    expect(button?.id).toBeTruthy();
    expect(label?.id).toBeTruthy();
    expect(button?.getAttribute('aria-labelledby')).toBe(label?.id + ' ' + button?.id);
    const menu = field.querySelector('[role="listbox"]');
    expect(menu?.getAttribute('aria-label')).toBe('estado');
    expect(button?.getAttribute('aria-controls')).toBe(menu?.id);
    expect(menu?.id).toBeTruthy();
  });
});

describe('createCoverField (grupo accesible)', () => {
  it('expone el campo como grupo etiquetado por su titulo', () => {
    const cover = createCoverField('', () => true);
    const group = cover.element;
    const label = group.querySelector('.campo-etiqueta');
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-labelledby')).toBe(label?.id);
    expect(label?.textContent).toBe('imagen de portada');
    expect(label?.tagName).toBe('SPAN');
  });
});
