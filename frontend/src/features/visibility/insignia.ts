/* wandori.os - Insignias de visibilidad (Mac 1-Bit via crearIcono).
 * Tres estados visuales: publico (ojo/globo), privado (ojo tachado),
 * solo_admin (escudo). El CSS las muestra solo con el modo activo. */

import { Eye, EyeOff, Shield, type IconNode } from 'lucide';
import { crearIcono } from '../../components/ui/icons/crear-icono';
import { createEl } from '../../utils/dom';
import type { EstadoVisibilidad } from './registro';

export const TEXTO_ESTADO: Readonly<Record<EstadoVisibilidad, string>> = {
  publico: 'Público: lo ven todos',
  privado: 'Privado: solo tú',
  solo_admin: 'Solo admin: no se ofrece al público',
};

const ICONO_ESTADO: Readonly<Record<EstadoVisibilidad, IconNode>> = {
  publico: Eye,
  privado: EyeOff,
  solo_admin: Shield,
};

export function crearInsigniaVisibilidad(estado: EstadoVisibilidad): HTMLElement {
  const insignia = createEl('span', {
    className: 'visibilidad-insignia visibilidad-insignia--' + estado,
    title: TEXTO_ESTADO[estado],
    'aria-label': TEXTO_ESTADO[estado],
  });
  insignia.append(crearIcono(ICONO_ESTADO[estado], 12));
  return insignia;
}

/** Pinta atributos data-visibilidad-* y la insignia hija en un elemento de superficie. */
export function aplicarAtributosVisibilidad(
  el: HTMLElement,
  kind: string,
  key: string,
  estado: EstadoVisibilidad,
): void {
  el.dataset.visibilidadKind = kind;
  el.dataset.visibilidadKey = key;
  el.dataset.visibilidadEstado = estado;
  el.classList.toggle('visibilidad--privado', estado === 'privado');
  el.classList.toggle('visibilidad--solo-admin', estado === 'solo_admin');
  let insignia = el.querySelector<HTMLElement>(':scope > .visibilidad-insignia');
  if (!insignia) {
    insignia = crearInsigniaVisibilidad(estado);
    el.appendChild(insignia);
  } else {
    insignia.replaceWith(crearInsigniaVisibilidad(estado));
  }
}

/** quitar atributos e insignia (p. ej. al volver a un item publico normal). */
export function limpiarVisibilidad(el: HTMLElement): void {
  delete el.dataset.visibilidadKind;
  delete el.dataset.visibilidadKey;
  delete el.dataset.visibilidadEstado;
  el.classList.remove('visibilidad--privado', 'visibilidad--solo-admin');
  el.querySelector<HTMLElement>(':scope > .visibilidad-insignia')?.remove();
}
