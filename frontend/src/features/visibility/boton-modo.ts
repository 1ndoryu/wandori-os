/* wandori.os - Boton del modo visibilidad y chip recordatorio. */

import { Eye } from 'lucide';
import { crearIcono } from '../../components/ui/icons/crear-icono';
import { createEl } from '../../utils/dom';
import { authStore } from '../../store';
import { alternarModoVisibilidad, modoVisibilidadStore } from './store';

export interface BotonModo {
  readonly element: HTMLButtonElement;
  readonly destroy: () => void;
}

/** Boton "Modo visibilidad": solo admin; refleja aria-pressed. */
export function crearBotonModoVisibilidad(className = ''): BotonModo {
  const boton = createEl('button', {
    type: 'button',
    className: ('boton-modo-visibilidad ' + className).trim(),
    'aria-label': 'Modo visibilidad',
    title: 'Modo visibilidad',
    'aria-pressed': 'false',
  });
  boton.append(
    crearIcono(Eye, 16),
    createEl('span', { className: 'boton-modo-visibilidad__texto', textContent: 'Modo visibilidad' }),
  );
  boton.addEventListener('click', () => {
    void alternarModoVisibilidad();
  });
  const sync = (): void => {
    const admin = authStore.get().capability === 'admin';
    boton.hidden = !admin;
    const activo = modoVisibilidadStore.get();
    boton.setAttribute('aria-pressed', String(activo));
    boton.classList.toggle('boton-modo-visibilidad--activo', activo);
    boton.title = activo ? 'Desactivar modo visibilidad' : 'Modo visibilidad';
  };
  const u1 = authStore.subscribeSimple(sync);
  const u2 = modoVisibilidadStore.subscribeSimple(sync);
  return { element: boton, destroy: () => { u1(); u2(); } };
}

export interface ChipModo {
  readonly element: HTMLElement;
  readonly destroy: () => void;
}

/** Chip recordatorio visible solo con el modo activo. */
export function crearChipModoVisibilidad(): ChipModo {
  const chip = createEl('div', {
    className: 'visibilidad-chip',
    role: 'status',
    textContent: 'Modo visibilidad · clic derecho para hacer público o privado',
  });
  const sync = (): void => {
    const visible = authStore.get().capability === 'admin' && modoVisibilidadStore.get();
    chip.hidden = !visible;
  };
  const u1 = authStore.subscribeSimple(sync);
  const u2 = modoVisibilidadStore.subscribeSimple(sync);
  return { element: chip, destroy: () => { u1(); u2(); chip.remove(); } };
}
