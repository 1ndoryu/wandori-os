/* wandori.os - Menu contextual ligero de visibilidad.
 * Se abre con clic derecho (o Shift+F10/ContextMenu) en superficies fuera
 * del escritorio; el escritorio usa CommandRegistry con los mismos adaptadores. */

import { createEl, obtenerRaizPortales } from '../../utils/dom';
import { crearInsigniaVisibilidad, TEXTO_ESTADO } from './insignia';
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

let cerrarMenuAbierto: (() => void) | null = null;

export function cerrarMenuVisibilidad(): void {
  cerrarMenuAbierto?.();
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

function construirMenu(ctx: ContextoMenu): HTMLElement {
  const menu = createEl('div', {
    className: 'visibilidad-menu',
    role: 'menu',
    'aria-label': 'Visibilidad de ' + ctx.title,
  });
  menu.append(
    createEl('div', { className: 'visibilidad-menu__titulo', textContent: ctx.title }),
    createEl('div', { className: 'visibilidad-menu__info' },
      crearInsigniaVisibilidad(ctx.estado),
      createEl('span', { textContent: TEXTO_ESTADO[ctx.estado] }),
    ),
  );
  const accion = ctx.esPublico ? 'hacer-privado' : 'hacer-publico';
  if (ctx.catalogo && ctx.estado !== 'solo_admin' && ctx.catalogo.actions.includes(accion)) {
    const opcion = createEl('button', {
      type: 'button',
      className: 'visibilidad-menu__opcion',
      role: 'menuitem',
      textContent: ctx.esPublico ? 'Hacer privado' : 'Hacer público',
    });
    opcion.addEventListener('click', () => {
      cerrarMenuVisibilidad();
      void alternarVisibilidad(ctx.catalogo as ItemVisibilidad, !ctx.esPublico);
    });
    menu.append(opcion);
  } else if (ctx.estado === 'solo_admin') {
    menu.append(createEl('div', { className: 'visibilidad-menu__nota', textContent: 'No se puede publicar.' }));
  }
  if (ctx.catalogo?.href) {
    const abrir = createEl('a', {
      className: 'visibilidad-menu__opcion',
      role: 'menuitem',
      href: ctx.catalogo.href,
      textContent: 'Abrir',
    });
    abrir.addEventListener('click', () => cerrarMenuVisibilidad());
    menu.append(abrir);
  }
  return menu;
}

/** Abre el menu de visibilidad para un item de cualquier superficie. */
export function abrirMenuVisibilidad(target: TargetMenuVisibilidad, evento: PuntoMenu): void {
  evento.preventDefault?.();
  evento.stopPropagation?.();
  cerrarMenuVisibilidad();
  const ctx = contextoDe(target);
  const menu = construirMenu(ctx);
  obtenerRaizPortales().append(menu);
  const ancho = menu.offsetWidth || 220;
  const alto = menu.offsetHeight || 140;
  menu.style.setProperty('--vis-menu-x', Math.max(4, Math.min(evento.clientX, window.innerWidth - ancho - 4)) + 'px');
  menu.style.setProperty('--vis-menu-y', Math.max(4, Math.min(evento.clientY, window.innerHeight - alto - 4)) + 'px');

  const cerrar = (): void => {
    document.removeEventListener('pointerdown', fuera, true);
    document.removeEventListener('keydown', tecla, true);
    window.removeEventListener('blur', cerrar);
    menu.remove();
    cerrarMenuAbierto = null;
  };
  const fuera = (e: PointerEvent): void => {
    if (!menu.contains(e.target as Node)) cerrar();
  };
  const tecla = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') cerrar();
  };
  cerrarMenuAbierto = cerrar;
  document.addEventListener('pointerdown', fuera, true);
  document.addEventListener('keydown', tecla, true);
  window.addEventListener('blur', cerrar);
  menu.querySelector<HTMLButtonElement>('button')?.focus();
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
