/* wandori.os - Menu contextual de visibilidad.
 * Usa el mismo componente que el menu contextual del OS (dropdown-menu) para
 * heredar superficie, ancho, espaciado, tipografia e iconos Mac 1-Bit.
 * Se abre con clic derecho (o Shift+F10/ContextMenu) en superficies fuera
 * del escritorio; el escritorio usa CommandRegistry con los mismos adaptadores. */

import { ExternalLink, Eye, EyeOff, Lock, type IconNode } from 'lucide';
import { closeDropdownMenu, openDropdownMenu, type DropdownMenuItem } from '../desktop/components/dropdown-menu';
import { navigate } from '../../router';
import { TEXTO_ESTADO } from './insignia';
import { itemDeCatalogo, alternarVisibilidad } from './store';
import type { EstadoVisibilidad, ItemVisibilidad } from './registro';

export interface TargetMenuVisibilidad {
  readonly kind: string;
  readonly key: string;
  readonly title?: string;
  readonly estado?: EstadoVisibilidad;
  readonly esPublico?: boolean;
}

export interface PuntoMenu {
  readonly clientX: number;
  readonly clientY: number;
  readonly preventDefault?: () => void;
  readonly stopPropagation?: () => void;
}

interface ContextoMenu {
  readonly catalogo: ItemVisibilidad | null;
  readonly estado: EstadoVisibilidad;
  readonly esPublico: boolean;
  readonly title: string;
}

const ICONO_ESTADO: Readonly<Record<EstadoVisibilidad, IconNode>> = {
  publico: Eye,
  privado: EyeOff,
  solo_admin: Lock,
};

export function cerrarMenuVisibilidad(): void {
  closeDropdownMenu();
}

function contextoDe(target: TargetMenuVisibilidad): ContextoMenu {
  const catalogo = itemDeCatalogo(target.kind, target.key);
  const estado = catalogo?.estado ?? target.estado ?? 'publico';
  return {
    catalogo,
    estado,
    esPublico: catalogo?.es_publico ?? target.esPublico ?? estado === 'publico',
    title: catalogo?.title ?? target.title ?? target.key,
  };
}

function construirItems(ctx: ContextoMenu): DropdownMenuItem[] {
  const items: DropdownMenuItem[] = [
    {
      icon: ICONO_ESTADO[ctx.estado],
      label: TEXTO_ESTADO[ctx.estado],
      disabled: true,
    },
  ];
  const accion = ctx.esPublico ? 'hacer-privado' : 'hacer-publico';
  if (ctx.catalogo && ctx.estado !== 'solo_admin' && ctx.catalogo.actions.includes(accion)) {
    items.push({
      icon: ctx.esPublico ? EyeOff : Eye,
      label: ctx.esPublico ? 'Hacer privado' : 'Hacer público',
      onClick: () => { void alternarVisibilidad(ctx.catalogo as ItemVisibilidad, !ctx.esPublico); },
    });
  }
  const href = ctx.catalogo?.href;
  if (href) {
    items.push({
      icon: ExternalLink,
      label: 'Abrir',
      onClick: () => navigate(href),
    });
  }
  return items;
}

/** Abre el menu de visibilidad para un item de cualquier superficie. */
export function abrirMenuVisibilidad(target: TargetMenuVisibilidad, evento: PuntoMenu): void {
  evento.preventDefault?.();
  evento.stopPropagation?.();
  cerrarMenuVisibilidad();
  const ctx = contextoDe(target);
  openDropdownMenu({
    items: construirItems(ctx),
    ariaLabel: 'Visibilidad de ' + ctx.title,
    positioning: 'fixed',
    x: evento.clientX,
    y: evento.clientY,
  });
}

/** Atajo para superficies: enlaza contextmenu y teclado de menu contextual. */
export function enlazarMenuVisibilidad(el: HTMLElement, getTarget: () => TargetMenuVisibilidad | null): () => void {
  const abrir = (e: MouseEvent): void => {
    const objetivo = e.target as HTMLElement | null;
    if (objetivo?.closest('input, textarea, select, [contenteditable]')) return;
    const target = getTarget();
    if (target) abrirMenuVisibilidad(target, e);
  };
  const teclado = (e: KeyboardEvent): void => {
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      const r = el.getBoundingClientRect();
      const target = getTarget();
      if (target) abrirMenuVisibilidad(target, { clientX: r.left + 8, clientY: r.top + 8, preventDefault: () => e.preventDefault() });
    }
  };
  el.addEventListener('contextmenu', abrir);
  el.addEventListener('keydown', teclado);
  return () => {
    el.removeEventListener('contextmenu', abrir);
    el.removeEventListener('keydown', teclado);
  };
}
