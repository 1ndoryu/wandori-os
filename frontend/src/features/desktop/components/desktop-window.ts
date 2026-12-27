import { Check, Maximize2, Minus, X, type IconNode } from 'lucide';
import { crearIcono as createElement } from '../../../components/ui/icons/crear-icono';
import { createEl } from '../../../utils/dom';
import type { AppEstilo, AppLayout, AppToolbarGroup, ToolbarItemRef } from '../../runtime/apps/app-registry';
import { CommandRegistry, type CommandContext } from '../../runtime/command-registry';
import { authStore } from '../../../store';
import { openDropdownMenu, type DropdownMenuItem } from './dropdown-menu';

/* [ISP] Subinterfaces cohesivas de la ventana: la estetica/layout no debe
 * acoplarse a los callbacks de ciclo de vida. DesktopWindowOptions conserva
 * la API publica identica (interseccion de ambas). */
export interface DesktopWindowLayout {
  title: string;
  content: HTMLElement;
  className?: string;
  active?: boolean;
  resizable?: boolean;
  layout?: AppLayout;
  /* Estilo visual que el shell aplica al cuerpo y a la franja de acciones. */
  estilo?: AppEstilo;
  /* Sin marco: ni barra de título ni toolbar del escritorio (la app trae la suya). */
  sinMarco?: boolean;
  /* Sin toolbar «Ventana», pero conserva la barra de título con sus controles. */
  sinToolbar?: boolean;
  toolbar?: AppToolbarGroup[];
  /* [018A-1] Franja de acciones inferior de la ventana: hija directa de
   * .desktop-window, debajo del body padded. La provee la app. */
  actions?: HTMLElement;
}

export interface DesktopWindowCallbacks {
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
}

export interface DesktopWindowOptions extends DesktopWindowLayout, DesktopWindowCallbacks {}

function createWindowControl(
  icon: IconNode,
  className: string,
  label: string,
  onActivate?: () => void,
): HTMLButtonElement {
  /* Controles de ventana: tamaño 32 para que Mac 1-Bit use la variante v24
   * fina (el CSS escala el SVG a --sistema-control-icono-tamano). */
  const control = createEl('button', { type: 'button', className: `desktop-window__control ${className}`, ariaLabel: label },
    createElement(icon, 32),
  );
  control.disabled = !onActivate;

  if (onActivate) control.addEventListener('click', onActivate);
  return control;
}

/* [297A-2] Receta visual única para todas las futuras aplicaciones.
 * Los controles son decorativos hasta que exista el gestor de ventanas.
 * [297A-29 F2] Devuelve { element, destroy } para cancelar la suscripción
 * del toolbar (login/logout en vivo) cuando la ventana se cierra. */
export function createDesktopWindow(options: DesktopWindowOptions): { element: HTMLElement; destroy: () => void } {
  const windowElement = createEl('section', { className: 'desktop-window', ariaLabel: `Ventana ${options.title}` });

  if (options.className) windowElement.classList.add(...options.className.split(' '));
  if (options.active) windowElement.classList.add('desktop-window--active');
  if (options.resizable) windowElement.classList.add('desktop-window--resizable');
  /* Sin marco: fuera también el borde del escritorio — el marco visible es el de la app
   * (si no, se dibujan dos líneas pegadas: la de la ventana y la del contenido). */
  if (options.sinMarco) windowElement.classList.add('desktop-window--sin-marco');

  /* Sin marco: la app dibuja su propia barra de ventana y el escritorio no estorba.
   * El titlebar tampoco se usa como asa de arrastre en ese caso (arrastra la suya). */
  let destroyToolbar = () => {};
  if (!options.sinMarco) {
    const closeControl = createWindowControl(
      X, 'desktop-window__control--close', `Cerrar ${options.title}`, options.onClose,
    );
    const minimizeControl = createWindowControl(
      Minus, 'desktop-window__control--minimize', `Minimizar ${options.title}`, options.onMinimize,
    );
    const titleBar = createEl('header', { className: 'desktop-window__titlebar' },
      closeControl,
      createEl('span', { className: 'desktop-window__title', textContent: options.title }),
      minimizeControl,
    );
    windowElement.append(titleBar);
  }

  /* App toolbar: las apps pueden pedir ocultarla (sinToolbar) sin perder el marco. */
  const conToolbar = !options.sinMarco && !options.sinToolbar;
  const allGroups: AppToolbarGroup[] = conToolbar ? [
    {
      label: 'Ventana',
      items: [
        { id: 'window:minimize', label: 'Minimizar', icon: Minus },
        { id: 'window:maximize', label: 'Maximizar', icon: Maximize2 },
        { id: 'navigation:copy-url' },
        '---',
        { id: 'window:close', label: 'Cerrar', icon: X },
      ],
    },
    ...(options.toolbar ?? []),
  ] : [];
  if (conToolbar) {
    const toolbar = createAppToolbar(allGroups, {
      onClose: options.onClose, onMinimize: options.onMinimize, onMaximize: options.onMaximize,
    });
    destroyToolbar = toolbar.destroy;
    windowElement.appendChild(toolbar.element);
  }

  const body = createEl('div', { className: 'desktop-window__body' });
  if (options.layout !== 'full-bleed') {
    body.classList.add('desktop-window__body--padded');
    if (options.layout === 'centered') body.classList.add('desktop-window__body--centered');
  }
  /* El scope VST lo aplica el shell al contenido y a la franja de acciones;
   * ni las apps ni las acciones lo escriben a mano. */
  if (options.estilo === 'vst') {
    body.setAttribute('data-estilo', 'vst');
    options.actions?.setAttribute('data-estilo', 'vst');
  }
  body.appendChild(options.content);
  windowElement.appendChild(body);

  /* [018A-1] Slot de acciones en el chrome: va después del body (fuera de
   * su padding y scroll), como franja inferior de la ventana. */
  if (options.actions) {
    windowElement.appendChild(options.actions);
  }

  return {
    element: windowElement,
    destroy: destroyToolbar,
  };
}

/* === App Toolbar === */

function resolveToolbarItem(
  ref: ToolbarItemRef,
): { id: string; label: string; icon?: IconNode; shortcut?: string } | null {
  if (ref === '---' || (typeof ref === 'object' && ref.id === '---')) return null;
  if (typeof ref === 'string') {
    const cmd = CommandRegistry.get(ref);
    if (!cmd) return null;
    return { id: ref, label: cmd.label, icon: cmd.icon, shortcut: cmd.shortcut };
  }
  const cmd = CommandRegistry.get(ref.id);
  if (!cmd && !ref.label) return null;
  return {
    id: ref.id,
    label: ref.label ?? (cmd ? cmd.label : ref.id),
    icon: (ref.icon === null ? undefined : ref.icon) ?? cmd?.icon,
    shortcut: cmd?.shortcut,
  };
}

type WindowCallbacks = { onClose?: () => void; onMinimize?: () => void; onMaximize?: () => void };

const WINDOW_CALLBACK_KEYS: Record<string, keyof WindowCallbacks> = {
  'window:close': 'onClose',
  'window:minimize': 'onMinimize',
  'window:maximize': 'onMaximize',
};

function currentToolbarContext(): CommandContext {
  return {
    capability: authStore.get().capability,
    presentationMode: 'desktop',
  };
}

function executeToolbarCommand(id: string, ctx: CommandContext, callbacks?: WindowCallbacks): void {
  if (id === 'window:minimize') { callbacks?.onMinimize?.(); return; }
  if (id === 'window:maximize') { callbacks?.onMaximize?.(); return; }
  if (id === 'window:close') { callbacks?.onClose?.(); return; }
  void CommandRegistry.execute(id, ctx);
}

function buildToolbarDropdownItem(
  ref: ToolbarItemRef,
  ctx: CommandContext,
  callbacks?: WindowCallbacks,
): DropdownMenuItem | null {
  if (ref === '---' || (typeof ref === 'object' && ref.id === '---')) {
    return { label: '', separator: true };
  }
  const resolved = resolveToolbarItem(ref);
  if (!resolved) return null;
  const cmd = CommandRegistry.get(resolved.id);
  let disabled = false;
  if (cmd?.isAvailable) {
    const availability = cmd.isAvailable(ctx);
    if (availability.state === 'hidden') return null;
    if (availability.state !== 'enabled') disabled = true;
  }
  /* [018A-71] Item activo con checkmark: el comando declara isActive
   * (filtros/vistas/toggles) y la superficie lo proyecta como Check,
   * patrón de menú de OS. Se evalúa en cada apertura, por lo que
   * refleja el estado al momento de abrir. */
  const active = cmd?.isActive?.(ctx) ?? false;
  const callbackKey = WINDOW_CALLBACK_KEYS[resolved.id];
  if (callbackKey && !callbacks?.[callbackKey]) disabled = true;
  return {
    icon: active ? Check : resolved.icon,
    label: resolved.label,
    shortcut: resolved.shortcut,
    disabled,
    onClick: disabled ? undefined : () => executeToolbarCommand(resolved.id, ctx, callbacks),
  };
}

function buildToolbarDropdownItems(
  group: AppToolbarGroup,
  ctx: CommandContext,
  callbacks?: WindowCallbacks,
): DropdownMenuItem[] {
  const items: DropdownMenuItem[] = [];
  for (const ref of group.items) {
    const item = buildToolbarDropdownItem(ref, ctx, callbacks);
    if (item) items.push(item);
  }
  return items;
}

function groupHasVisibleItem(group: AppToolbarGroup, ctx: CommandContext): boolean {
  for (const ref of group.items) {
    if (ref === '---' || (typeof ref === 'object' && ref.id === '---')) continue;
    const resolved = resolveToolbarItem(ref);
    if (!resolved) continue;
    const cmd = CommandRegistry.get(resolved.id);
    if (cmd?.isAvailable) {
      const avail = cmd.isAvailable(ctx);
      if (avail.state === 'hidden') continue;
    }
    return true;
  }
  return false;
}

function buildToolbarEntry(group: AppToolbarGroup, callbacks?: WindowCallbacks): HTMLElement {
  const btn = createEl('button', { type: 'button', className: 'desktop-app-toolbar__item', textContent: group.label, ariaHaspopup: 'menu' });
  const entry = createEl('div', { className: 'desktop-app-toolbar__entry' }, btn);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    btn.setAttribute('aria-expanded', 'true');
    const items = buildToolbarDropdownItems(group, currentToolbarContext(), callbacks);
    const rect = btn.getBoundingClientRect();
    openDropdownMenu({
      items,
      positioning: 'fixed',
      x: rect.left,
      y: rect.bottom,
      ariaLabel: group.label,
      onClose: () => { btn.setAttribute('aria-expanded', 'false'); },
    });
  });
  return entry;
}

/* [297A-29 F2] Toolbar reactivo a la capacidad.
 * - La capacidad se lee EN VIVO (authStore.get()) al abrir cada menú, no al
 *   crear el toolbar: login/logout con la ventana abierta se reflejan en la
 *   próxima apertura sin reabrir la ventana.
 * - Se suscribe a authStore para re-renderizar los grupos cuando cambia la
 *   capacidad (login/logout en vivo).
 * - Un grupo cuyos items son todos hidden (p.ej. acciones admin-only con
 *   adminOnly()) se oculta completo: el shell no hace if/else por capacidad.
 * - Devuelve { element, destroy } para cancelar la suscripción en teardown. */
export function createAppToolbar(
  groups: AppToolbarGroup[],
  callbacks?: WindowCallbacks,
): { element: HTMLElement; destroy: () => void } {
  const toolbar = createEl('div', { className: 'desktop-app-toolbar' });
  const render = (): void => {
    toolbar.textContent = '';
    const ctx = currentToolbarContext();
    for (const group of groups) {
      if (!groupHasVisibleItem(group, ctx)) continue;
      toolbar.appendChild(buildToolbarEntry(group, callbacks));
    }
  };
  render();
  /* Re-render en login/logout: la visibilidad de grupos admin-only cambia en vivo */
  const unsubscribe = authStore.subscribe(() => render());
  return { element: toolbar, destroy: unsubscribe };
}
