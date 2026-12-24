/* wandori.os — Mobile Gestures
 * Gestos de presentación móvil, sin lógica de negocio ni comandos propios.
 * Un long press solo proyecta una acción externa; la superficie decide qué
 * comandos mostrar. [297A-12 §3] */

export interface LongPressOptions {
  readonly delayMs?: number;
  readonly movementThreshold?: number;
  readonly onLongPress: (event: PointerEvent) => void;
}

export interface LongPressBinding {
  readonly destroy: () => void;
}

export interface LongPressDragOptions {
  readonly delayMs?: number;
  readonly movementThreshold?: number;
  readonly onLongPress: (event: PointerEvent) => void;
  readonly onLongPressEnd: (event: PointerEvent) => void;
  readonly onDragStart: (event: PointerEvent) => void;
  readonly onDragMove: (event: PointerEvent) => void;
  readonly onDragEnd: (event: PointerEvent) => void;
}

interface PressState {
  timer: ReturnType<typeof setTimeout> | undefined;
  startX: number;
  startY: number;
  activePointerId: number | undefined;
  capturedPointerId: number | undefined;
  suppressNextClick: boolean;
}

interface DragGestureState extends PressState {
  longPressed: boolean;
  dragging: boolean;
}

interface GestureHandlers {
  onPointerDown: (event: PointerEvent) => void;
  onPointerMove: (event: PointerEvent) => void;
  onPointerEnd: (event: PointerEvent) => void;
  onClick: (event: MouseEvent) => void;
}

function attachGestureListeners(element: HTMLElement, handlers: GestureHandlers): () => void {
  element.addEventListener('pointerdown', handlers.onPointerDown);
  element.addEventListener('pointermove', handlers.onPointerMove);
  element.addEventListener('pointerup', handlers.onPointerEnd);
  element.addEventListener('pointercancel', handlers.onPointerEnd);
  element.addEventListener('lostpointercapture', handlers.onPointerEnd);
  element.addEventListener('click', handlers.onClick, true);
  return () => {
    element.removeEventListener('pointerdown', handlers.onPointerDown);
    element.removeEventListener('pointermove', handlers.onPointerMove);
    element.removeEventListener('pointerup', handlers.onPointerEnd);
    element.removeEventListener('pointercancel', handlers.onPointerEnd);
    element.removeEventListener('lostpointercapture', handlers.onPointerEnd);
    element.removeEventListener('click', handlers.onClick, true);
  };
}

function capturePointer(
  element: HTMLElement,
  pointerId: number,
  state: { capturedPointerId: number | undefined },
): void {
  if (!element.setPointerCapture) return;
  try {
    element.setPointerCapture(pointerId);
    state.capturedPointerId = pointerId;
  } catch {
    /* El entorno puede no permitir captura durante un evento sintético. */
  }
}

function releasePointer(element: HTMLElement, state: { capturedPointerId: number | undefined }): void {
  const pointerId = state.capturedPointerId;
  state.capturedPointerId = undefined;
  if (pointerId === undefined || !element.releasePointerCapture) return;
  try {
    if (!element.hasPointerCapture || element.hasPointerCapture(pointerId)) {
      element.releasePointerCapture(pointerId);
    }
  } catch {
    /* La captura puede haberse liberado automáticamente por el navegador. */
  }
}

function handleGestureClick(event: MouseEvent, state: PressState): void {
  if (!state.suppressNextClick) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  state.suppressNextClick = false;
}

function clearPressState(element: HTMLElement, state: PressState): void {
  if (state.timer) clearTimeout(state.timer);
  state.timer = undefined;
  state.activePointerId = undefined;
  releasePointer(element, state);
}

function clearDragState(element: HTMLElement, state: DragGestureState): void {
  if (state.timer) clearTimeout(state.timer);
  state.timer = undefined;
  state.activePointerId = undefined;
  state.longPressed = false;
  state.dragging = false;
  releasePointer(element, state);
}

/**
 * Long press con transición opcional a drag.
 * Un tap no intercepta el click del control; un long press sin movimiento
 * termina en menú; un movimiento posterior al umbral termina en drag.
 */
export function bindLongPressDrag(
  element: HTMLElement,
  options: LongPressDragOptions,
): LongPressBinding {
  const delayMs = options.delayMs ?? 500;
  const movementThreshold = options.movementThreshold ?? 10;
  const state: DragGestureState = {
    timer: undefined,
    startX: 0,
    startY: 0,
    activePointerId: undefined,
    capturedPointerId: undefined,
    suppressNextClick: false,
    longPressed: false,
    dragging: false,
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    clearDragState(element, state);
    state.suppressNextClick = false;
    state.activePointerId = event.pointerId;
    state.startX = event.clientX;
    state.startY = event.clientY;
    capturePointer(element, event.pointerId, state);
    state.timer = setTimeout(() => {
      state.timer = undefined;
      state.longPressed = true;
      state.suppressNextClick = true;
      options.onLongPress(event);
    }, delayMs);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== state.activePointerId) return;
    const moved = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
    if (!state.longPressed) {
      if (moved > movementThreshold) clearDragState(element, state);
      return;
    }
    if (!state.dragging && moved > movementThreshold) {
      state.dragging = true;
      options.onDragStart(event);
    }
    if (state.dragging) {
      event.preventDefault();
      options.onDragMove(event);
    }
  };

  const onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== state.activePointerId) return;
    if (state.dragging) options.onDragEnd(event);
    else if (state.longPressed) options.onLongPressEnd(event);
    clearDragState(element, state);
  };

  const onClick = (event: MouseEvent): void => { handleGestureClick(event, state); };
  const detach = attachGestureListeners(element, { onPointerDown, onPointerMove, onPointerEnd, onClick });
  return {
    destroy: (): void => {
      clearDragState(element, state);
      detach();
    },
  };
}

export function bindLongPress(
  element: HTMLElement,
  options: LongPressOptions,
): LongPressBinding {
  const delayMs = options.delayMs ?? 500;
  const movementThreshold = options.movementThreshold ?? 10;
  const state: PressState = {
    timer: undefined,
    startX: 0,
    startY: 0,
    activePointerId: undefined,
    capturedPointerId: undefined,
    suppressNextClick: false,
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    /* Un gesto nuevo siempre empieza sin la supresión del gesto anterior.
     * Esto evita bloquear un click legítimo si el navegador no emite el click
     * sintético después de un long press. */
    state.suppressNextClick = false;
    clearPressState(element, state);
    state.activePointerId = event.pointerId;
    capturePointer(element, event.pointerId, state);
    state.startX = event.clientX;
    state.startY = event.clientY;
    state.timer = setTimeout(() => {
      state.timer = undefined;
      state.suppressNextClick = true;
      options.onLongPress(event);
    }, delayMs);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== state.activePointerId) return;
    const moved = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
    if (moved > movementThreshold) clearPressState(element, state);
  };

  const onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== state.activePointerId) return;
    clearPressState(element, state);
  };

  const onClick = (event: MouseEvent): void => { handleGestureClick(event, state); };
  const detach = attachGestureListeners(element, { onPointerDown, onPointerMove, onPointerEnd, onClick });
  return {
    destroy: (): void => {
      clearPressState(element, state);
      detach();
    },
  };
}
