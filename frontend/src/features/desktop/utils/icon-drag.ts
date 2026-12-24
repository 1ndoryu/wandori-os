/* wandori.os — Pointer Drag Manager
 * Sistema de drag unificado basado en Pointer Events.
 * Reemplaza HTML5 DnD (Finder) y el reordering por separado (desktop).
 * Usa data-drop-target + data-drop-id como registry de drop zones.
 * Usa document.elementFromPoint para encontrar targets bajo el cursor.
 * [Auditoría v2] Unificación Finder ↔ desktop.
 */

import type { NodeId } from '../../runtime/workspace/types';
import { findReorderIndex, findDropTarget, makeDropTarget, updateHighlight, isGridTarget, type HighlightSession } from './icon-reorder';
import { getGridMetrics, getCellAt, DESKTOP_MIN_WIDTH } from './icon-grid';

/* Re-export para compatibilidad — otros módulos importan desde icon-drag */
export { makeDropTarget };

/** Resultado de un drop. */
export interface DragDropResult {
  readonly sourceId: string;
  readonly targetId: string;
  readonly sourceContext: string;
  readonly targetContext: string;
  readonly reorderIndex?: number;
}

export type DragDropHandler = (result: DragDropResult) => void;

interface DragSession extends HighlightSession {
  readonly sourceId: string;
  readonly sourceContext: string;
  readonly ghost: HTMLElement;
  readonly onReorder?: (draggedId: NodeId, targetIndex: number) => void;
  /** [297A-20] Soltar en celda snap del grid del escritorio.
   * [018A-97] groupIds = grupo capturado al INICIO del gesto (pointerdown),
   * no la selección en el momento del drop: arrastrar un icono no
   * seleccionado altera solo ese aunque quede una selección residual. */
  readonly onPlaceCell?: (draggedId: NodeId, col: number, row: number, groupIds: readonly string[]) => void;
}

interface DragOptions {
  el: HTMLElement;
  nodeId: string;
  context: string;
  gridEl: HTMLElement;
  itemSelector: string;
  onReorder?: (draggedId: NodeId, targetIndex: number) => void;
  onPlaceCell?: (draggedId: NodeId, col: number, row: number, groupIds: readonly string[]) => void;
  onGroupDrop?: (draggedId: NodeId, targetId: string, groupIds: readonly string[]) => void;
}

interface DragState {
  startX: number;
  startY: number;
  groupIds: readonly string[];
}

const DRAG_THRESHOLD = 6;

let activeSession: DragSession | null = null;
let globalDropHandler: DragDropHandler | null = null;

export function onGlobalDrop(handler: DragDropHandler): () => void {
  globalDropHandler = handler;
  return () => {
    if (globalDropHandler === handler) globalDropHandler = null;
  };
}

function beginPointerDrag(
  e: PointerEvent,
  el: HTMLElement,
  state: DragState,
  getGroupIds?: () => readonly string[],
): boolean {
  if (e.button !== 0) return false;
  state.startX = e.clientX;
  state.startY = e.clientY;
  /* [058A-4] Grupo capturado al iniciar el gesto; no cambia durante el drag
   * aunque la selección del store sí lo haga. */
  state.groupIds = getGroupIds?.() ?? [];
  el.classList.add('desktop-icon--gesture');
  return true;
}

function movePointerDrag(e: PointerEvent, opts: DragOptions, state: DragState): void {
  const dx = e.clientX - state.startX;
  const dy = e.clientY - state.startY;
  if (!activeSession && Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD) {
    opts.el.classList.add('desktop-icon--dragging');
    const ghost = opts.el.cloneNode(true) as HTMLElement;
    ghost.className = 'desktop-icon desktop-icon--ghost';
    document.body.appendChild(ghost);
    const placement = Boolean(opts.onPlaceCell) && window.innerWidth >= DESKTOP_MIN_WIDTH;
    activeSession = {
      sourceId: opts.nodeId,
      sourceContext: opts.context,
      ghost,
      gridEl: opts.gridEl,
      itemSelector: opts.itemSelector,
      onReorder: opts.onReorder,
      onPlaceCell: opts.onPlaceCell,
      placement,
      highlightEl: null,
      currentTarget: null,
    } satisfies DragSession;
  }
  if (!activeSession) return;
  const rect = opts.el.getBoundingClientRect();
  activeSession.ghost.style.setProperty('--ghost-x', `${e.clientX - rect.width / 2}px`);
  activeSession.ghost.style.setProperty('--ghost-y', `${e.clientY - rect.height / 2}px`);
  const target = findDropTarget(e.clientX, e.clientY, activeSession.ghost, opts.gridEl);
  updateHighlight(target, e.clientX, e.clientY, activeSession);
}

function handleTargetDrop(e: PointerEvent, target: HTMLElement, opts: DragOptions, state: DragState): void {
  const targetId = target.dataset.dropId ?? '';
  const targetContext = target.dataset.dropContext ?? '';
  if (isGridTarget(target, opts.gridEl) && opts.onReorder) {
    const targetIndex = findReorderIndex(e.clientX, e.clientY, opts.gridEl, opts.itemSelector);
    if (targetIndex >= 0) opts.onReorder(opts.nodeId as NodeId, targetIndex);
    return;
  }
  if (!(globalDropHandler || opts.onGroupDrop) || !targetId) return;
  if (state.groupIds.length > 1 && opts.onGroupDrop) {
    /* [058A-4] Drag de grupo: el caller mueve todos los ids capturados. */
    opts.onGroupDrop(opts.nodeId as NodeId, targetId, state.groupIds);
    return;
  }
  if (globalDropHandler) {
    globalDropHandler({
      sourceId: opts.nodeId,
      targetId,
      sourceContext: opts.context,
      targetContext,
    });
  }
}

function finishPointerDrag(e: PointerEvent, opts: DragOptions, state: DragState): void {
  opts.el.classList.remove('desktop-icon--gesture');
  if (!activeSession) return;
  const session = activeSession;
  const target = findDropTarget(e.clientX, e.clientY, session.ghost, null);
  /* [297A-20] Modo snap: el drop se decide por geometría, no por el elemento
   * bajo el cursor. Si el puntero cae en una celda del grid se coloca aunque
   * haya una ventana encima (las ventanas ya no bloquean el escritorio). */
  if (session.placement && opts.onPlaceCell) {
    const metrics = getGridMetrics(opts.gridEl, opts.itemSelector);
    const cell = getCellAt(e.clientX, e.clientY, metrics);
    /* [018A-97] Entregar el grupo capturado en pointerdown para que el
     * escritorio decida el drag de grupo por el gesto, no por la selección
     * del drop. */
    if (cell) opts.onPlaceCell(opts.nodeId, cell.col, cell.row, state.groupIds);
  } else if (target) {
    handleTargetDrop(e, target, opts, state);
  }
  opts.el.classList.remove('desktop-icon--dragging');
  session.ghost.remove();
  session.highlightEl?.remove();
  session.currentTarget?.classList.remove('desktop-icon--drop-hover');
  activeSession = null;
}

export function enableDrag(options: {
  el: HTMLElement;
  nodeId: string;
  context: string;
  gridEl: HTMLElement;
  itemSelector?: string;
  onReorder?: (draggedId: NodeId, targetIndex: number) => void;
  onPlaceCell?: (draggedId: NodeId, col: number, row: number, groupIds: readonly string[]) => void;
  /* [058A-4][018A-97] Drag de grupo: getGroupIds se consulta en pointerdown
   * (selección en ese instante) y el grupo capturado NO cambia durante el
   * drag aunque la selección del store sí lo haga. El escritorio lo entrega
   * a onPlaceCell para decidir el grupo por el gesto; onGroupDrop lo usa el
   * Finder (reorder por índice). */
  getGroupIds?: () => readonly string[];
  onGroupDrop?: (draggedId: NodeId, targetId: string, groupIds: readonly string[]) => void;
}): () => void {
  const {
    el, nodeId, context, gridEl, itemSelector = '.desktop-icon--interactive',
    onReorder, onPlaceCell, getGroupIds, onGroupDrop,
  } = options;
  const state: DragState = { startX: 0, startY: 0, groupIds: [] };
  const dragOptions: DragOptions = { el, nodeId, context, gridEl, itemSelector, onReorder, onPlaceCell, onGroupDrop };

  function onPointerDown(e: PointerEvent): void {
    if (!beginPointerDrag(e, el, state, getGroupIds)) return;
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
  }

  function onPointerMove(e: PointerEvent): void {
    movePointerDrag(e, dragOptions, state);
  }

  function onPointerUp(e: PointerEvent): void {
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    finishPointerDrag(e, dragOptions, state);
  }

  el.addEventListener('pointerdown', onPointerDown);
  return () => {
    el.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    el.classList.remove('desktop-icon--gesture');
  };
}
