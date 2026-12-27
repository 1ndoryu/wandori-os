/* [058A-4] Banda de selección múltiple (rubber band) estilo Windows.
 * Arrastrar un rectángulo desde el fondo de un contenedor (grid del escritorio
 * o del Finder) selecciona los ítems que intersecta. El feedback provisional
 * (clase --banded) se aplica sobre los elementos SIN tocar el store; al soltar,
 * onApply decide la selección definitiva (aditiva con Ctrl/Cmd). La
 * intersección se calcula en coordenadas de viewport para que scroll o
 * transforms no rompan la matemática.
 * Gotcha: el contenedor debe tener position:relative (la banda es absolute);
 * un clic simple sobre el fondo sin arrastre llama onApply([], false), que el
 * caller traduce a "limpiar selección" (igual que Windows). */

import { createEl } from '../../../utils/dom';
import { rectFromClientRect, intersectRects, computeBandHits } from './selection-band-math';

export type { Rect } from './selection-band-math';

export interface BandItem {
  id: string;
  el: HTMLElement;
}

export interface SelectionBandOptions {
  container: HTMLElement;
  /** Ítems seleccionables actuales (id + elemento). Se consulta en cada
   * movimiento y al soltar, nunca se cachea: el grid puede haber cambiado. */
  getItems: () => readonly BandItem[];
  /** Aplica la selección final al store. additive = Ctrl/Cmd durante el gesto. */
  onApply: (ids: readonly string[], additive: boolean) => void;
  /** Clase de la banda (absolute, pintada por CSS con tokens del sistema). */
  bandClass?: string;
  /** Clase provisional en ítems intersectados durante el arrastre. */
  itemFeedbackClass?: string;
}

interface BandState {
  container: HTMLElement;
  getItems: () => readonly BandItem[];
  onApply: (ids: readonly string[], additive: boolean) => void;
  bandClass: string;
  itemFeedbackClass?: string;
  bandEl: HTMLElement | null;
  startX: number;
  startY: number;
  additive: boolean;
  pointerId: number;
  moved: boolean;
  active: boolean;
  currentHits: Set<HTMLElement>;
  removeWindowListeners: (() => void) | null;
}

/** Distancia mínima (px) de arrastre para considerar que hubo banda y no un
 * clic simple sobre el fondo. */
const MOVE_THRESHOLD_PX = 4;

function applyBandFeedback(state: BandState, els: readonly HTMLElement[]): void {
  if (!state.itemFeedbackClass) return;
  const next = new Set(els);
  for (const el of state.currentHits) {
    if (!next.has(el)) el.classList.remove(state.itemFeedbackClass);
  }
  for (const el of next) {
    if (!state.currentHits.has(el)) el.classList.add(state.itemFeedbackClass);
  }
  state.currentHits = next;
}

function clearBandFeedback(state: BandState): void {
  if (!state.itemFeedbackClass) return;
  for (const el of state.currentHits) el.classList.remove(state.itemFeedbackClass);
  state.currentHits = new Set();
}

function updateBandGeometry(state: BandState, clientX: number, clientY: number): void {
  if (!state.bandEl) return;
  const containerRect = state.container.getBoundingClientRect();
  /* [058A-4 fix] La banda se recorta al área del contenedor. Sin recorte, al
   * arrastrar más allá de los bordes creaba scrollable overflow en el scroll
   * container del Finder (.desktop-window__body con overflow:auto), lo que
   * activaba las barras de scroll vertical y horizontal del explorador. En
   * Windows la banda también se recorta a la ventana. clientWidth/Height =
   * tamaño del padding box (el área visible del grid). */
  const maxX = state.container.clientWidth;
  const maxY = state.container.clientHeight;
  const x1 = Math.max(0, Math.min(state.startX, clientX) - containerRect.left);
  const y1 = Math.max(0, Math.min(state.startY, clientY) - containerRect.top);
  const x2 = Math.min(maxX, Math.max(state.startX, clientX) - containerRect.left);
  const y2 = Math.min(maxY, Math.max(state.startY, clientY) - containerRect.top);
  state.bandEl.style.setProperty('--band-x', `${x1}px`);
  state.bandEl.style.setProperty('--band-y', `${y1}px`);
  state.bandEl.style.setProperty('--band-w', `${Math.max(0, x2 - x1)}px`);
  state.bandEl.style.setProperty('--band-h', `${Math.max(0, y2 - y1)}px`);
  const band = rectFromClientRect(state.bandEl.getBoundingClientRect());
  const hits = state.getItems()
    .filter(i => intersectRects(band, rectFromClientRect(i.el.getBoundingClientRect())))
    .map(i => i.el);
  applyBandFeedback(state, hits);
}

function handleBandPointerMove(state: BandState, e: PointerEvent): void {
  if (!state.active) return;
  // Si el contenedor se reconstruyo a mitad del gesto, la banda quedo fuera del DOM: se reancla.
  if (state.bandEl && !state.bandEl.isConnected) state.container.appendChild(state.bandEl);
  /* [058A-4 fix] Suprime el gesto nativo de scroll mientras se arrastra la
   * banda (la pulsación prolongada sobre el fondo no debe desplazar el
   * scroll container del Finder). */
  e.preventDefault();
  if (!state.moved && Math.hypot(e.clientX - state.startX, e.clientY - state.startY) < MOVE_THRESHOLD_PX) {
    return;
  }
  state.moved = true;
  updateBandGeometry(state, e.clientX, e.clientY);
}

function computeFinalBandHits(state: BandState): string[] {
  if (!state.bandEl) return [];
  const band = rectFromClientRect(state.bandEl.getBoundingClientRect());
  const items = state.getItems();
  const hitIds = computeBandHits(
    band,
    items.map(i => ({ id: i.id, rect: rectFromClientRect(i.el.getBoundingClientRect()) })),
  );
  state.bandEl.remove();
  state.bandEl = null;
  return hitIds;
}

function finishBandGesture(state: BandState): void {
  if (!state.active) return;
  state.active = false;
  document.body.classList.remove('desktop-band-active');
  state.removeWindowListeners?.();
  state.removeWindowListeners = null;
  try { state.container.releasePointerCapture(state.pointerId); } catch (err) { console.warn('[selection-band] releasePointerCapture sin captura activa', err); }
  if (!state.moved) {
    /* Clic simple sobre el fondo: sin banda, se limpia la selección. */
    clearBandFeedback(state);
    state.bandEl?.remove();
    state.bandEl = null;
    state.onApply([], false);
    return;
  }
  /* Calcular hits ANTES de remover la banda (necesitamos su rect final). */
  const hitIds = computeFinalBandHits(state);
  clearBandFeedback(state);
  state.onApply(hitIds, state.additive);
}

function beginBandGesture(state: BandState, e: PointerEvent): void {
  /* Solo el fondo del contenedor inicia la banda; los ítems gestionan su
   * propio mousedown/pointerdown y son hijos, así que target !== container. */
  if (e.button !== 0 || e.target !== state.container) return;
  e.preventDefault();
  state.active = true;
  state.moved = false;
  state.startX = e.clientX;
  state.startY = e.clientY;
  state.additive = e.ctrlKey || e.metaKey;
  state.pointerId = e.pointerId;
  // Captura del puntero: los movimientos siguen llegando aunque pase sobre items u otras ventanas.
  try { state.container.setPointerCapture(e.pointerId); } catch (err) { console.warn('[selection-band] setPointerCapture no disponible', err); }
  state.bandEl = createEl('div', { className: state.bandClass });
  state.container.appendChild(state.bandEl);
  /* Mientras dura el gesto, los iframes no se quedan el puntero: sin esto, al pasar sobre una
   * ventana VST encima los pointermove dejan de llegar a este documento y la banda se congela. */
  document.body.classList.add('desktop-band-active');
  const onMove = (ev: PointerEvent): void => { handleBandPointerMove(state, ev); };
  const onUp = (): void => { finishBandGesture(state); };
  // En captura: ningun stopPropagation del contenido puede dejar la banda sorda.
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onUp, true);
  state.removeWindowListeners = () => {
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onUp, true);
  };
}

export function enableSelectionBand(options: SelectionBandOptions): () => void {
  const {
    container,
    getItems,
    onApply,
    bandClass = 'desktop-selection-band',
    itemFeedbackClass,
  } = options;
  const state: BandState = {
    container,
    getItems,
    onApply,
    bandClass,
    itemFeedbackClass,
    bandEl: null,
    startX: 0,
    startY: 0,
    additive: false,
    pointerId: -1,
    moved: false,
    active: false,
    currentHits: new Set<HTMLElement>(),
    removeWindowListeners: null,
  };
  const onPointerDown = (e: PointerEvent): void => { beginBandGesture(state, e); };
  container.addEventListener('pointerdown', onPointerDown);
  return () => {
    container.removeEventListener('pointerdown', onPointerDown);
    if (state.active) {
      state.active = false;
      document.body.classList.remove('desktop-band-active');
      state.removeWindowListeners?.();
      state.removeWindowListeners = null;
    }
    clearBandFeedback(state);
    state.bandEl?.remove();
    state.bandEl = null;
  };
}
