import { openAppWindow } from '../runtime/session/route-app-adapter';
import { resolvePublicResourceTarget } from '../runtime/workspace/public-resource-locator';
import { selectSingle, isSelected, toggleSelect, extendSelect, getSelectedIds } from '../runtime/selection-store';
import { workspaceStore, reorderDesktopNodes } from '../runtime/workspace/workspace-store';
import type { ResolvedNode } from '../runtime/workspace/types';
import type { CommandTarget } from '../runtime/command-registry';
import { authStore } from '../../store';
import { openContextMenu } from './components/desktop-context-menu';
import { enableDrag } from './utils/icon-drag';
import { planDesktopPlacement } from './utils/icon-group-drag';
import { DESKTOP_MIN_WIDTH, getGridMetrics } from './utils/icon-grid';
import { reflowPositions } from './utils/icon-grid-placement';
import { moveNodesPosition } from '../runtime/workspace/sync/overlay-mutations';

export interface GridReflowState {
  lastColumns: number;
  lastRows: number;
}

export function resolveActivateOnDesktop(
  node: ResolvedNode,
  extraActions?: Record<string, () => void>,
): (() => void) | undefined {
  if (extraActions?.[node.id]) return extraActions[node.id];
  if (node.type === 'folder') return () => { void openAppWindow('finder', { folderId: node.id }); };
  if (node.type === 'resource' && node.resourceKind) {
    const entry = resolvePublicResourceTarget(node);
    if (entry) return () => { void openAppWindow(entry.appId, entry.params); };
    /* [058A-3] Sin URL pública el recurso no se muestra en el escritorio:
     * devolver undefined excluye el nodo del grid (activableNodes). */
    return undefined;
  }
  if (node.refId) return () => { void openAppWindow(node.refId!); };
  return undefined;
}

export function selectGridIconMouseDown(
  nodeId: string,
  event: MouseEvent,
  getIdsInOrder: () => readonly string[],
): void {
  if (event.button !== 0 || event.detail !== 1) return;
  /* [058A-4] Selección múltiple estilo Windows: Ctrl/Cmd alterna,
   * Shift extiende rango (orden visible del grid) y el clic simple
   * reemplaza. Un clic sobre un ítem YA seleccionado conserva la
   * selección (permite arrastrar el grupo, igual que Windows). */
  if (event.ctrlKey || event.metaKey) toggleSelect(nodeId, 'desktop');
  else if (event.shiftKey) extendSelect(nodeId, getIdsInOrder(), 'desktop');
  else if (!isSelected(nodeId, 'desktop')) selectSingle(nodeId, 'desktop');
}

function buildGridContextTargets(nodeId: string): CommandTarget[] | null {
  const ws = workspaceStore.get();
  if (!ws.nodes[nodeId]) return null;
  /* [058A-4] Clic derecho sobre un ítem de la multi-selección: el menú
   * actúa sobre TODOS los seleccionados. Sobre un ítem no seleccionado,
   * se selecciona solo ese (comportamiento Windows). */
  const alreadySelected = isSelected(nodeId, 'desktop');
  const ids = alreadySelected ? getSelectedIds() : [nodeId];
  if (!alreadySelected) selectSingle(nodeId, 'desktop');
  return ids
    .map(id => ws.nodes[id])
    .filter((n): n is ResolvedNode => Boolean(n))
    .map((n): CommandTarget => ({ id: n.refId ?? n.id, kind: n.type === 'app' ? 'app' : 'shortcut' }));
}

export function openGridIconContextMenu(nodeId: string, event: MouseEvent): void {
  event.preventDefault();
  const targets = buildGridContextTargets(nodeId);
  if (!targets) return;
  openContextMenu({
    context: 'icon',
    targets,
    capability: authStore.get().capability,
    x: event.clientX,
    y: event.clientY,
  });
}

function getDesktopGroupIds(): string[] {
  return getSelectedIds().filter((id) => isSelected(id, 'desktop'));
}

function reorderDesktopByIndex(draggedId: string, targetIndex: number): void {
  /* Reorder por índice (mobileOrder) — usado solo como fallback móvil.
   * En desktop/tablet el drag usa onPlaceCell (297A-20). */
  const ws = workspaceStore.get();
  const currentIds = Object.values(ws.nodes)
    .filter((n) => n.parentId === 'desktop')
    .sort((a, b) => (a.mobileOrder ?? 0) - (b.mobileOrder ?? 0))
    .map((n) => n.id);
  const fromIndex = currentIds.indexOf(draggedId);
  if (fromIndex < 0 || fromIndex === targetIndex) return;
  const reordered = [...currentIds];
  reordered.splice(fromIndex, 1);
  reordered.splice(targetIndex, 0, draggedId);
  reorderDesktopNodes(reordered);
}

function placeDesktopNode(
  grid: HTMLElement,
  draggedId: string,
  col: number,
  row: number,
  groupIds: readonly string[],
): void {
  /* [297A-20][018A-97] Snap-grid: resuelve el drag por el gesto y
   * persiste en el overlay con un solo update (moves en batch).
   * El grupo se decide con los ids capturados en pointerdown: con
   * selección residual que no incluye al arrastrado, planDesktopPlacement
   * cae al plan único (se altera solo ese icono); con el arrastrado
   * seleccionado, clampa los miembros a los límites del grid y
   * desplaza a los ocupantes de las celdas destino. */
  const ws = workspaceStore.get();
  const desktopNodes = Object.values(ws.nodes).filter((n) => n.parentId === 'desktop');
  const metrics = getGridMetrics(grid);
  const plan = planDesktopPlacement(desktopNodes, draggedId, { col, row }, groupIds, metrics);
  moveNodesPosition(plan.moves);
}

export function bindGridIconDrag(iconEl: HTMLElement, grid: HTMLElement, nodeId: string): () => void {
  return enableDrag({
    el: iconEl,
    nodeId,
    context: 'desktop',
    gridEl: grid,
    itemSelector: '.desktop-icon--interactive',
    /* [018A-97] El grupo se captura en pointerdown (inicio del gesto) y
     * enableDrag lo entrega a onPlaceCell; así la decisión no depende de
     * la selección en el momento del drop. Solo los ids de la superficie
     * escritorio participan (018A-95: el Finder no contamina el grupo). */
    getGroupIds: getDesktopGroupIds,
    onReorder: (draggedId, targetIndex) => { reorderDesktopByIndex(draggedId, targetIndex); },
    onPlaceCell: (draggedId, col, row, groupIds) => { placeDesktopNode(grid, draggedId, col, row, groupIds); },
  });
}

export function performGridReflow(grid: HTMLElement, state: GridReflowState): void {
  /* En móvil (<769) las posiciones se ignoran; no reencuadrar. */
  if (window.innerWidth < DESKTOP_MIN_WIDTH) {
    const metrics = getGridMetrics(grid);
    state.lastColumns = metrics.columns;
    state.lastRows = metrics.rows;
    return;
  }
  const metrics = getGridMetrics(grid);
  if (metrics.columns === state.lastColumns && metrics.rows === state.lastRows) return;
  state.lastColumns = metrics.columns;
  state.lastRows = metrics.rows;
  const ws = workspaceStore.get();
  const desktopNodes = Object.values(ws.nodes).filter((n) => n.parentId === 'desktop');
  /* [297A-20] El reflow solo devuelve movimientos que cambian: con la
   * geometría unificada y el grupo resuelto no reempaqueta todo el grid
   * salvo overlap/fuera-de-bounds reales tras un cambio de columnas/filas. */
  const plan = reflowPositions(desktopNodes, metrics);
  if (plan.moves.length > 0) moveNodesPosition(plan.moves);
}
