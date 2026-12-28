/* wandori.os — Drag & Resize
 * Patrón estándar: pointerdown inicia, document-level pointermove/pointerup terminan.
 * Lógica de cálculo en resize-edges.ts; detección de cursor en resize-edges.ts. */

import { updateWindowBounds, focusWindow, clampWindowBounds, getWindows, toggleMaximizeWindow } from '../../runtime/session/window-manager';
import { CommandRegistry } from '../../runtime/command-registry';
import { detectEdge, cursorForEdge, calculateResizeBounds, type ResizeEdge } from './resize-edges';

export interface DragResizeOptions {
  windowEl: HTMLElement;
  instanceId: string;
  dragHandle: HTMLElement;
  resizable: boolean;
}

interface ActiveDrag { startX: number; startY: number; startLeft: number; startTop: number; }
interface ActiveResize { edge: ResizeEdge; startX: number; startY: number; startLeft: number; startTop: number; startW: number; startH: number; }

const MIN_W = 200;
const MIN_H = 150;
const EDGE_SIZE = 4;

function applyDragMove(windowEl: HTMLElement, drag: ActiveDrag, e: PointerEvent): void {
  const clamped = clampWindowBounds(
    drag.startLeft + e.clientX - drag.startX,
    drag.startTop + e.clientY - drag.startY,
    windowEl.offsetWidth, windowEl.offsetHeight,
  );
  windowEl.style.setProperty('--win-x', `${clamped.x}px`);
  windowEl.style.setProperty('--win-y', `${clamped.y}px`);
}

function applyResizeMove(windowEl: HTMLElement, resize: ActiveResize, e: PointerEvent): void {
  const raw = calculateResizeBounds(
    resize.edge, e.clientX - resize.startX, e.clientY - resize.startY,
    resize.startLeft, resize.startTop, resize.startW, resize.startH,
    MIN_W, MIN_H,
  );
  const c = clampWindowBounds(raw.x, raw.y, raw.w, raw.h);
  windowEl.style.setProperty('--win-x', `${c.x}px`);
  windowEl.style.setProperty('--win-y', `${c.y}px`);
  windowEl.style.setProperty('--win-w', `${c.w}px`);
  windowEl.style.setProperty('--win-h', `${c.h}px`);
}

function commitWindowBounds(windowEl: HTMLElement, instanceId: string): void {
  const cs = getComputedStyle(windowEl);
  const g = (v: string) => parseInt(cs.getPropertyValue(v), 10) || 0;
  updateWindowBounds(instanceId, {
    x: g('--win-x'), y: g('--win-y'), w: g('--win-w'), h: g('--win-h'),
  });
}

function updateWindowCursor(windowEl: HTMLElement, resizable: boolean, e: MouseEvent): void {
  if (!resizable) {
    windowEl.style.removeProperty('--win-cursor');
    return;
  }
  const borde = cursorForEdge(detectEdge(e, windowEl, EDGE_SIZE));
  if (borde) windowEl.style.setProperty('--win-cursor', borde);
  else windowEl.style.removeProperty('--win-cursor');
}

interface DragResizeHandlers {
  onTitleBarDblClick: (e: MouseEvent) => void;
  onDragPointerDown: (e: PointerEvent) => void;
  onDocumentPointerMove: (e: PointerEvent) => void;
  onDocumentPointerUp: () => void;
  onMouseMove: (e: MouseEvent) => void;
  onMouseDown: (e: MouseEvent) => void;
  onMouseLeave: () => void;
}

function attachDragResizeListeners(
  windowEl: HTMLElement,
  dragHandle: HTMLElement,
  resizable: boolean,
  handlers: DragResizeHandlers,
): () => void {
  dragHandle.addEventListener('dblclick', handlers.onTitleBarDblClick);
  dragHandle.addEventListener('pointerdown', handlers.onDragPointerDown);
  document.addEventListener('pointermove', handlers.onDocumentPointerMove);
  document.addEventListener('pointerup', handlers.onDocumentPointerUp);
  if (resizable) {
    windowEl.addEventListener('mousemove', handlers.onMouseMove);
    windowEl.addEventListener('mousedown', handlers.onMouseDown);
    windowEl.addEventListener('mouseleave', handlers.onMouseLeave);
  }
  return () => {
    dragHandle.removeEventListener('dblclick', handlers.onTitleBarDblClick);
    dragHandle.removeEventListener('pointerdown', handlers.onDragPointerDown);
    document.removeEventListener('pointermove', handlers.onDocumentPointerMove);
    document.removeEventListener('pointerup', handlers.onDocumentPointerUp);
    if (resizable) {
      windowEl.removeEventListener('mousemove', handlers.onMouseMove);
      windowEl.removeEventListener('mousedown', handlers.onMouseDown);
      windowEl.removeEventListener('mouseleave', handlers.onMouseLeave);
    }
  };
}

/* Una ventana maximizada no se mueve tal cual: al agarrarla para moverla
 * (o redimensionarla) deja de estar maximizada y recupera su borde;
 * el gesto continúa desde los bounds restaurados. */
function restoreIfMaximized(instanceId: string): void {
  const win = getWindows().find(w => w.instanceId === instanceId);
  if (win?.state === 'maximized') toggleMaximizeWindow(instanceId);
}

function currentBounds(windowEl: HTMLElement, instanceId: string) {
  const win = getWindows().find(w => w.instanceId === instanceId);
  return win?.bounds ?? { x: windowEl.offsetLeft, y: windowEl.offsetTop, w: windowEl.offsetWidth, h: windowEl.offsetHeight };
}

/** Activa drag y resize en una ventana. Devuelve cleanup. */
export function enableDragResize(opts: DragResizeOptions): () => void {
  const { windowEl, instanceId, dragHandle, resizable } = opts;
  let drag: ActiveDrag | null = null;
  let resize: ActiveResize | null = null;

  function onTitleBarDblClick(e: MouseEvent): void {
    if ((e.target as HTMLElement).closest('button')) return;
    focusWindow(instanceId);
    void CommandRegistry.execute('window:maximize', {
      targets: [{ id: instanceId, kind: 'window' }],
    });
  }

  function onDragPointerDown(e: PointerEvent): void {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    restoreIfMaximized(instanceId);
    const bounds = currentBounds(windowEl, instanceId);
    drag = { startX: e.clientX, startY: e.clientY, startLeft: bounds.x, startTop: bounds.y };
    focusWindow(instanceId);
  }

  function onResizePointerDown(e: MouseEvent | PointerEvent, edge: ResizeEdge): void {
    e.preventDefault();
    e.stopPropagation();
    restoreIfMaximized(instanceId);
    const bounds = currentBounds(windowEl, instanceId);
    resize = {
      edge, startX: e.clientX, startY: e.clientY,
      startLeft: bounds.x, startTop: bounds.y,
      startW: bounds.w, startH: bounds.h,
    };
    focusWindow(instanceId);
  }

  function onDocumentPointerMove(e: PointerEvent): void {
    if (drag) {
      applyDragMove(windowEl, drag, e);
      return;
    }
    if (resize) applyResizeMove(windowEl, resize, e);
  }

  function onDocumentPointerUp(): void {
    if (drag) { drag = null; commitWindowBounds(windowEl, instanceId); }
    if (resize) { resize = null; commitWindowBounds(windowEl, instanceId); }
  }

  function onMouseMove(e: MouseEvent): void {
    if (!drag && !resize) updateWindowCursor(windowEl, resizable, e);
  }

  function onMouseDown(e: MouseEvent): void {
    if (!resizable) return;
    if (dragHandle.contains(e.target as Node)) return;
    const edge = detectEdge(e, windowEl, EDGE_SIZE);
    if (edge) onResizePointerDown(e, edge);
  }

  function onMouseLeave(): void {
    if (!drag && !resize) windowEl.style.removeProperty('--win-cursor');
  }

  return attachDragResizeListeners(windowEl, dragHandle, resizable, {
    onTitleBarDblClick,
    onDragPointerDown,
    onDocumentPointerMove,
    onDocumentPointerUp,
    onMouseMove,
    onMouseDown,
    onMouseLeave,
  });
}
