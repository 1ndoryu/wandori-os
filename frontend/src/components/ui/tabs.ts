/* wandori.os — Barra de pestañas (universal)
 * Componente autocontenido para navegación por tabs en apps (Admin y futuras).
 * [317A-1] El estado activo se resuelve con clase + aria-selected; el consumidor
 * NO añade utilidades externas (flex-fila/gap/mb/border): el componente posee su
 * propio layout para que ninguna app dependa del padding/margin del contenedor.
 * Patrón WAI-ARIA completo: tablist/tab/tabpanel, aria-controls, roving tabindex
 * y navegación con flechas, Home y End. */

import { createEl } from '../../utils/dom';

export interface TabDef {
  /** ID estable; se entrega en onSwitch y distingue la pestaña activa. */
  id: string;
  /** Etiqueta visible. */
  label: string;
}

export interface TabsOptions {
  tabs: TabDef[];
  /** Tab activo inicial (por defecto el primero). */
  initial?: string;
  /** Callback al cambiar de tab (recibe el id activo). Se dispara también al inicializar. */
  onSwitch?: (id: string) => void;
  /** Nombre accesible del tablist. */
  label?: string;
  /** Prefijo para ids de tabs y paneles; por defecto se genera uno único. */
  panelId?: string;
}

export interface TabBar {
  /** Elemento raíz de la barra (role=tablist). */
  el: HTMLElement;
  /** Cambiar de tab programáticamente (actualiza estado y dispara onSwitch). */
  select: (id: string) => void;
  /** Tab activo actual ('' si no hay ninguno). */
  getActive: () => string;
  /** ID que debe llevar el panel de contenido de esa pestaña. */
  panelId: (id: string) => string;
  /** ID de la pestaña (para aria-labelledby del panel). */
  tabId: (id: string) => string;
  /** Conecta un elemento contenedor como tabpanel de la pestaña activa. */
  connectPanel: (panel: HTMLElement, id: string) => void;
}

let tabsSeq = 0;

/** Conecta un contenedor como tabpanel de la pestaña `id` con los ids que
 * genera createTabs para el prefijo indicado (mismo contrato que connectPanel). */
export function conectarTabPanel(panel: HTMLElement, prefijo: string, id: string): void {
  panel.id = prefijo + '-panel-' + id;
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', prefijo + '-tab-' + id);
  panel.tabIndex = 0;
}

export function createTabs(options: TabsOptions): TabBar {
  const { tabs, initial, onSwitch } = options;
  const buttons = new Map<string, HTMLButtonElement>();
  const baseId = options.panelId ?? 'tabs-' + (++tabsSeq);
  const tabId = (id: string): string => baseId + '-tab-' + id;
  const panelId = (id: string): string => baseId + '-panel-' + id;

  const bar = createEl('div', {
    className: 'barra-tabs',
    role: 'tablist',
    'aria-label': options.label ?? 'Secciones',
  });

  function select(id: string): void {
    for (const def of tabs) {
      const btn = buttons.get(def.id);
      if (!btn) continue;
      const active = def.id === id;
      btn.classList.toggle('barra-tabs__tab--activa', active);
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
    }
    onSwitch?.(id);
  }

  function focusAndSelect(index: number): void {
    const target = tabs[(index + tabs.length) % tabs.length];
    if (!target) return;
    select(target.id);
    buttons.get(target.id)?.focus();
  }

  tabs.forEach((def, index) => {
    const btn = createEl('button', {
      className: 'barra-tabs__tab boton',
      textContent: def.label,
      role: 'tab',
      type: 'button',
      id: tabId(def.id),
      'aria-controls': panelId(def.id),
    }) as HTMLButtonElement;
    btn.setAttribute('aria-selected', 'false');
    btn.tabIndex = -1;
    btn.addEventListener('click', () => select(def.id));
    btn.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        focusAndSelect(index + 1);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        focusAndSelect(index - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        focusAndSelect(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        focusAndSelect(tabs.length - 1);
      }
    });
    buttons.set(def.id, btn);
    bar.appendChild(btn);
  });

  select(initial ?? tabs[0]?.id ?? '');

  return {
    el: bar,
    select,
    getActive: () => {
      for (const def of tabs) {
        if (buttons.get(def.id)?.classList.contains('barra-tabs__tab--activa')) return def.id;
      }
      return '';
    },
    panelId,
    tabId,
    connectPanel(panel, id) { conectarTabPanel(panel, baseId, id); },
  };
}
