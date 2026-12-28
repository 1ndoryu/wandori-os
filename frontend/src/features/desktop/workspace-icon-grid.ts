/* wandori.os — Workspace Icon Grid
 * Grid reactivo de iconos del escritorio suscrito a workspaceStore.
 * [Plan 297A-11 §9.4] Extraído de desktop-shell.ts para reducir acoplamiento. */

import {
  FileUser,
  Folder,
  ShieldUser,
  type IconNode,
} from 'lucide';
import { createEl } from '../../utils/dom';
import { createDesktopIcon } from './components/desktop-icon';
import { createIconContrast } from './utils/icon-contrast';
import { selectionStore, selectMany, clearSelection, isSelected } from '../runtime/selection-store';
import { workspaceStore } from '../runtime/workspace/workspace-store';
import type { ResolvedNode } from '../runtime/workspace/types';
import { AppRegistry } from '../runtime/apps/app-registry';
import { resolveResourceIcon, resolveResourceIconType } from '../runtime/resource-type-registry';
import { enableSelectionBand } from './utils/selection-band';
import { aplicarAtributosVisibilidad, limpiarVisibilidad } from '../visibility/insignia';
import { reconcileChildren } from '../../utils/reconcile';
import {
  resolveActivateOnDesktop,
  selectGridIconMouseDown,
  openGridIconContextMenu,
  bindGridIconDrag,
  performGridReflow,
  type GridReflowState,
} from './workspace-icon-grid-actions';

const SHELL_ICON_MAP: Record<string, IconNode> = {
  'profile': FileUser,
  'admin': ShieldUser,
};

export function resolveNodeIcon(node: ResolvedNode): IconNode {
  if (node.type === 'app' && node.refId) {
    const app = AppRegistry.get(node.refId);
    if (app) return app.icon;
  }
  /* [018A-79] Los recursos resuelven su icono en ResourceTypeRegistry (fuente
   * única con Finder y móvil); antes el fallback genérico devolvía carpeta. */
  if (node.type === 'resource' && node.resourceKind) {
    return resolveResourceIcon(node.resourceKind);
  }
  return SHELL_ICON_MAP[node.id] ?? Folder;
}

export function resolveNodeIconType(node: ResolvedNode): 'folder' | 'document' | 'application' {
  if (node.type === 'app' && node.refId) {
    const app = AppRegistry.get(node.refId);
    if (app?.iconType) return app.iconType;
  }
  if (node.type === 'folder') return 'folder';
  /* [018A-79] El tipo semántico también sale del registro (iconType por kind). */
  if (node.type === 'resource' && node.resourceKind) {
    return resolveResourceIconType(node.resourceKind);
  }
  if (node.type === 'shortcut') return 'document';
  return 'application';
}

export interface WorkspaceIconGrid {
  readonly element: HTMLElement;
  readonly destroy: () => void;
}

/* [018A-88] Reflejo visual de la selección en el escritorio: clase
 * .desktop-icon--selected + aria-selected. La clase ya existía en
 * createDesktopIcon y su CSS, pero nadie la cableaba al selectionStore
 * (la selección solo vivía en el store, sin estado visible). */
function applyIconSelection(el: HTMLElement, nodeId: string): void {
  const selected = isSelected(nodeId, 'desktop');
  el.classList.toggle('desktop-icon--selected', selected);
  el.setAttribute('aria-selected', String(selected));
}

/** [297A-20] Aplica la posición snap del nodo al elemento (o lo devuelve a auto-flow).
 * Usa custom properties para que el CSS decida la colocación y el media query
 * móvil pueda ignorarla sin JS. */
function applyIconPosition(el: HTMLElement, node: ResolvedNode): void {
  if (node.position) {
    el.classList.add('desktop-icon--posicionado');
    el.style.setProperty('--icono-col', String(node.position.col + 1));
    el.style.setProperty('--icono-row', String(node.position.row + 1));
  } else {
    el.classList.remove('desktop-icon--posicionado');
    el.style.removeProperty('--icono-col');
    el.style.removeProperty('--icono-row');
  }
}

function aplicarVisibilidadIcono(el: HTMLElement, node: ResolvedNode): void {
  if (node.visibilidad) {
    el.classList.add('visibilidad-ancla');
    aplicarAtributosVisibilidad(
      el,
      node.visKind ?? (node.type === 'app' ? 'app' : 'shortcut'),
      node.visKey ?? node.refId ?? node.id,
      node.visibilidad,
    );
  } else if (el.dataset.visibilidadEstado) {
    el.classList.remove('visibilidad-ancla');
    limpiarVisibilidad(el);
  }
}

function mountGridIcon(
  node: ResolvedNode,
  grid: HTMLElement,
  extraActions: Record<string, () => void> | undefined,
  dragCleanups: Map<string, () => void>,
  getIdsInOrder: () => readonly string[],
): HTMLElement {
  const onActivate = resolveActivateOnDesktop(node, extraActions);
  if (!onActivate) return createEl('span'); /* placeholder */
  const iconEl = createDesktopIcon({
    label: node.label,
    type: resolveNodeIconType(node),
    selected: isSelected(node.id, 'desktop'),
    lucideIcon: resolveNodeIcon(node),
    onActivate,
  });
  iconEl.setAttribute('data-node-id', node.id);
  applyIconSelection(iconEl, node.id);
  aplicarVisibilidadIcono(iconEl, node);
  iconEl.addEventListener('mousedown', (e) => {
    selectGridIconMouseDown(node.id, e, getIdsInOrder);
  });
  iconEl.addEventListener('contextmenu', (e) => {
    openGridIconContextMenu(node.id, e);
  });
  const cleanup = bindGridIconDrag(iconEl, grid, node.id);
  dragCleanups.set(node.id, cleanup);
  applyIconPosition(iconEl, node);
  return iconEl;
}

function updateGridIconElement(el: HTMLElement, node: ResolvedNode): void {
  const label = el.querySelector('.desktop-icon__label');
  if (label && label.textContent !== node.label) {
    label.textContent = node.label;
  }
  const newType = resolveNodeIconType(node);
  el.classList.remove('desktop-icon--folder', 'desktop-icon--document', 'desktop-icon--application');
  el.classList.add(`desktop-icon--${newType}`);
  applyIconSelection(el, node.id);
  applyIconPosition(el, node);
  aplicarVisibilidadIcono(el, node);
}

function renderGridChildren(
  grid: HTMLElement,
  nodes: ResolvedNode[],
  extraActions: Record<string, () => void> | undefined,
  dragCleanups: Map<string, () => void>,
  getIdsInOrder: () => readonly string[],
): void {
  reconcileChildren(
    grid,
    nodes,
    (node) => node.id,
    (node) => mountGridIcon(node, grid, extraActions, dragCleanups, getIdsInOrder),
    (el, node) => { updateGridIconElement(el, node); },
  );
}

function bindSelectionVisuals(grid: HTMLElement): () => void {
  /* [018A-88] Reflejo en vivo de la selección: al cambiar selectionStore
   * (clic en un icono, Ctrl+clic, clic en fondo) se re-aplica el estado
   * visual sin reconstruir el grid. */
  return selectionStore.subscribe(() => {
    for (const el of grid.children) {
      const id = el.getAttribute('data-node-id');
      if (id) applyIconSelection(el as HTMLElement, id);
    }
  });
}

function createGridSelectionBand(grid: HTMLElement): () => void {
  /* [058A-4] Banda de selección (rubber band) desde el fondo del escritorio.
   * El clic simple en el fondo sin arrastre termina en onApply([], false) →
   * clearSelection (comportamiento anterior). El feedback provisional usa
   * .desktop-icon--banded (mismo patrón visual que --selected) sin tocar el
   * store hasta soltar. Con Ctrl/Cmd la banda es aditiva. */
  return enableSelectionBand({
    container: grid,
    getItems: () => Array.from(grid.children)
      .filter((el): el is HTMLElement => el instanceof HTMLElement && el.classList.contains('desktop-icon--interactive') && Boolean(el.getAttribute('data-node-id')))
      .map(el => ({ id: el.getAttribute('data-node-id')!, el })),
    itemFeedbackClass: 'desktop-icon--banded',
    onApply: (ids, additive) => {
      if (ids.length === 0 && !additive) {
        clearSelection();
        return;
      }
      selectMany(ids, 'desktop', { additive });
    },
  });
}

export function createWorkspaceIconGrid(extraActions?: Record<string, () => void>): WorkspaceIconGrid {
  const grid = createEl('div', { className: 'desktop-icon-grid', ariaLabel: 'Objetos del escritorio' });
  const iconContrast = createIconContrast(grid);
  const dragCleanups = new Map<string, () => void>();
  /* [058A-4] Nodos visibles actuales en orden de grid: idsInOrder para el rango
   * con Shift y fuente de ítems de la banda de selección. Se actualiza en cada
   * render del workspace. */
  let activableNodes: ResolvedNode[] = [];
  const stopWorkspace = workspaceStore.subscribe((ws) => {
    const desktopNodes = Object.values(ws.nodes)
      .filter((n) => n.parentId === 'desktop')
      .sort((a, b) => (a.mobileOrder ?? 0) - (b.mobileOrder ?? 0));
    activableNodes = desktopNodes.filter(n => resolveActivateOnDesktop(n, extraActions));
    const activeIds = new Set(activableNodes.map(n => n.id));
    for (const [id, cleanup] of dragCleanups) {
      if (!activeIds.has(id)) {
        cleanup();
        dragCleanups.delete(id);
      }
    }
    renderGridChildren(grid, activableNodes, extraActions, dragCleanups, () => activableNodes.map(n => n.id));
    iconContrast.schedule();
  });
  const stopSelection = bindSelectionVisuals(grid);
  const stopSelectionBand = createGridSelectionBand(grid);
  /* [297A-20] Reflow eficiente al cambiar el tamaño del grid.
   * Debounce 150ms; solo recalcula si cambiaron columns/rows (layout real).
   * El reflow se aplica en un único update batch del overlay, y no toca el
   * store si no hay movimientos (métricas iguales ⇒ return O(1)). */
  const reflowState: GridReflowState = { lastColumns: 0, lastRows: 0 };
  const doReflow = (): void => {
    performGridReflow(grid, reflowState);
    iconContrast.schedule();
  };
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  let frameHandle: number | undefined;
  const onWindowResize = (): void => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(doReflow, 150);
  };
  window.addEventListener('resize', onWindowResize);
  /* Inicializar métricas tras el primer paint (el grid ya está en el DOM). */
  frameHandle = requestAnimationFrame(() => {
    doReflow();
    frameHandle = undefined;
  });
  const destroy = (): void => {
    stopWorkspace();
    stopSelection();
    stopSelectionBand();
    iconContrast.destroy();
    window.removeEventListener('resize', onWindowResize);
    window.clearTimeout(resizeTimer);
    if (frameHandle !== undefined) cancelAnimationFrame(frameHandle);
    for (const cleanup of dragCleanups.values()) cleanup();
    dragCleanups.clear();
    grid.replaceChildren();
  };
  return { element: grid, destroy };
}
