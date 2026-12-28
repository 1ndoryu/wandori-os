/* Peso visual del respaldo Lucide en modo Mac 1-Bit: los iconos propios de
 * app (sin datos en el catálogo píxel) no deben verse finos junto a la
 * carpeta, que se dibuja en píxeles. En modo Lucide no se toca el trazo. */
import { afterEach, describe, expect, it } from 'vitest';
import { Folder } from 'lucide';
import { crearIcono } from '../crear-icono';
import { setConjuntoIconos } from '../icon-set-store';
import { Pulso } from '../pulso';
import { Task } from '../task';

afterEach(() => {
  setConjuntoIconos('mac1bit');
});

describe('crearIcono', () => {
  it('mac1bit: la carpeta se dibuja en píxeles y el icono de app sin datos iguala el peso (trazo 1.5)', () => {
    setConjuntoIconos('mac1bit');
    const carpeta = crearIcono(Folder, 16);
    expect(carpeta.querySelectorAll('rect').length).toBeGreaterThan(0);
    expect(carpeta.style.strokeWidth).toBe('');
    expect(carpeta.classList.contains('icono-respaldo')).toBe(false);
    /* Task ya tiene datos Mac 1-Bit (task.ts); Pulso sigue siendo solo Lucide. */
    expect(crearIcono(Task, 16).querySelectorAll('rect').length).toBeGreaterThan(0);
    const app = crearIcono(Pulso, 16);
    expect(app.querySelectorAll('rect').length).toBe(0);
    expect(app.style.strokeWidth).toBe('');
    expect(app.classList.contains('icono-respaldo')).toBe(true);
  });

  it('mac1bit: por encima de 24px manda la variante v24 y el respaldo no cambia el trazo', () => {
    setConjuntoIconos('mac1bit');
    expect(crearIcono(Task, 32).style.strokeWidth).toBe('');
  });

  it('lucide: ni la carpeta ni los iconos de app llevan trazo inline', () => {
    setConjuntoIconos('lucide');
    expect(crearIcono(Task, 16).style.strokeWidth).toBe('');
    expect(crearIcono(Folder, 16).style.strokeWidth).toBe('');
    expect(crearIcono(Folder, 16).querySelectorAll('rect').length).toBe(0);
  });
});
