/* wandori.os — Contraste de etiquetas de iconos del escritorio
 * Elige por icono si la etiqueta va clara u oscura según la luminancia de la
 * imagen de fondo justo debajo (como Windows), respetando cover + centro. */

import { appearanceStore, DEFAULT_WALLPAPER } from '../../runtime/sync/appearance-store';

type FondoIcono = 'claro' | 'oscuro';
type EstadoImagen = 'vacia' | 'cargando' | 'lista' | 'error';
type ResultadoFondo = FondoIcono | 'error' | null;

export interface IconContrastController {
  readonly schedule: () => void;
  readonly destroy: () => void;
}

interface CargaImagen {
  url: string;
  imagen: HTMLImageElement | null;
  estado: EstadoImagen;
  generacion: number;
}

const UMBRAL_FONDO_OSCURO = 0.179;
const MAX_MUESTRA_ANCHO = 96;
const MAX_MUESTRA_ALTO = 48;

function canalLineal(valor: number): number {
  const s = valor / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminanciaRelativa(r: number, g: number, b: number): number {
  return 0.2126 * canalLineal(r) + 0.7152 * canalLineal(g) + 0.0722 * canalLineal(b);
}

/** Rectángulo de la etiqueta en coordenadas del workspace, o null si no se ve. */
function rectVisible(workspaceRect: DOMRect, labelRect: DOMRect): {
  x0: number; y0: number; x1: number; y1: number;
} | null {
  const x0 = Math.max(0, labelRect.left - workspaceRect.left);
  const y0 = Math.max(0, labelRect.top - workspaceRect.top);
  const x1 = Math.min(workspaceRect.width, labelRect.right - workspaceRect.left);
  const y1 = Math.min(workspaceRect.height, labelRect.bottom - workspaceRect.top);
  if (x1 - x0 < 1 || y1 - y0 < 1) return null;
  return { x0, y0, x1, y1 };
}

/** Región equivalente en la imagen original con background-size: cover y centro. */
function regionEnImagen(
  img: HTMLImageElement,
  workspaceRect: DOMRect,
  vista: { x0: number; y0: number; x1: number; y1: number },
): { sx: number; sy: number; sw: number; sh: number } | null {
  const escala = Math.max(
    workspaceRect.width / img.naturalWidth,
    workspaceRect.height / img.naturalHeight,
  );
  const origenX = (workspaceRect.width - img.naturalWidth * escala) / 2;
  const origenY = (workspaceRect.height - img.naturalHeight * escala) / 2;
  let sx = (vista.x0 - origenX) / escala;
  let sy = (vista.y0 - origenY) / escala;
  let sw = (vista.x1 - vista.x0) / escala;
  let sh = (vista.y1 - vista.y0) / escala;
  if (sx < 0) { sw += sx; sx = 0; }
  if (sy < 0) { sh += sy; sy = 0; }
  sw = Math.min(sw, img.naturalWidth - sx);
  sh = Math.min(sh, img.naturalHeight - sy);
  if (sw <= 0 || sh <= 0) return null;
  return { sx, sy, sw, sh };
}

function clasificarFondo(
  img: HTMLImageElement,
  workspaceRect: DOMRect,
  labelRect: DOMRect,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
): ResultadoFondo {
  const vista = rectVisible(workspaceRect, labelRect);
  if (!vista) return null;
  const origen = regionEnImagen(img, workspaceRect, vista);
  if (!origen) return null;
  canvas.width = Math.max(1, Math.min(MAX_MUESTRA_ANCHO, Math.ceil(vista.x1 - vista.x0)));
  canvas.height = Math.max(1, Math.min(MAX_MUESTRA_ALTO, Math.ceil(vista.y1 - vista.y0)));
  try {
    ctx.drawImage(img, origen.sx, origen.sy, origen.sw, origen.sh, 0, 0, canvas.width, canvas.height);
    const datos = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let suma = 0;
    let n = 0;
    for (let i = 0; i < datos.length; i += 4) {
      if (datos[i + 3] === 0) continue;
      suma += luminanciaRelativa(datos[i], datos[i + 1], datos[i + 2]);
      n += 1;
    }
    if (n === 0) return null;
    return suma / n < UMBRAL_FONDO_OSCURO ? 'oscuro' : 'claro';
  } catch {
    /* Imagen de otro origen (canvas contaminado): se marca como error. */
    return 'error';
  }
}

function limpiarContraste(grid: HTMLElement): void {
  for (const icono of Array.from(grid.querySelectorAll<HTMLElement>('.desktop-icon'))) {
    if (icono.hasAttribute('data-fondo-icono')) icono.removeAttribute('data-fondo-icono');
  }
}

function aplicarContraste(
  grid: HTMLElement,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
): boolean {
  const workspace = grid.closest<HTMLElement>('.desktop-workspace');
  if (!workspace) return true;
  const workspaceRect = workspace.getBoundingClientRect();
  if (workspaceRect.width <= 0 || workspaceRect.height <= 0) return true;
  for (const icono of Array.from(grid.querySelectorAll<HTMLElement>('.desktop-icon'))) {
    const label = icono.querySelector<HTMLElement>('.desktop-icon__label');
    const fondo = label
      ? clasificarFondo(img, workspaceRect, label.getBoundingClientRect(), canvas, ctx)
      : null;
    if (fondo === 'error') return false;
    if (fondo) icono.dataset.fondoIcono = fondo;
    else icono.removeAttribute('data-fondo-icono');
  }
  return true;
}

function cargarImagen(
  carga: CargaImagen,
  url: string,
  alLista: () => void,
  alError: () => void,
): void {
  carga.url = url;
  carga.imagen = null;
  carga.estado = 'cargando';
  const generacion = ++carga.generacion;
  const img = new Image();
  img.decoding = 'async';
  img.addEventListener('load', () => {
    if (generacion !== carga.generacion) return;
    carga.imagen = img;
    carga.estado = 'lista';
    alLista();
  });
  img.addEventListener('error', () => {
    if (generacion !== carga.generacion) return;
    carga.estado = 'error';
    alError();
  });
  img.src = url;
}

export function createIconContrast(grid: HTMLElement): IconContrastController {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const carga: CargaImagen = { url: '', imagen: null, estado: 'vacia', generacion: 0 };
  let frame = 0;
  let destruido = false;

  const programar = (): void => {
    if (destruido || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      aplicar();
    });
  };

  const aplicar = (): void => {
    if (destruido) return;
    const url = appearanceStore.get().wallpaper || DEFAULT_WALLPAPER;
    if (!url) {
      limpiarContraste(grid);
      return;
    }
    if (url !== carga.url) {
      limpiarContraste(grid);
      cargarImagen(
        carga,
        url,
        programar,
        () => { if (!destruido) limpiarContraste(grid); },
      );
      return;
    }
    if (carga.estado === 'error') {
      limpiarContraste(grid);
      return;
    }
    if (carga.estado !== 'lista' || !carga.imagen || !ctx) return;
    if (!aplicarContraste(grid, canvas, ctx, carga.imagen)) {
      console.warn('[contraste] no se pudo muestrear el fondo; se usa el color del tema');
      carga.estado = 'error';
      limpiarContraste(grid);
    }
  };

  const stopApariencia = appearanceStore.subscribeSimple(programar);
  /* jsdom (tests) no trae ResizeObserver: la vista previa sigue con resize. */
  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(programar) : null;
  resizeObserver?.observe(grid);
  window.addEventListener('resize', programar);
  document.fonts?.ready
    .then(() => { if (!destruido) programar(); })
    .catch((error: unknown) => { console.warn('[contraste] fuentes no listas', error); });
  programar();

  return {
    schedule: programar,
    destroy: (): void => {
      destruido = true;
      carga.generacion += 1;
      stopApariencia();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', programar);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
