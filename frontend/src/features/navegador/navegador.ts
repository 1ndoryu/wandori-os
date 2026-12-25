/* wandori.os — Navegador: programa del OS que carga páginas propias.
 * Hoy trae «Todos los VST» (wandori.us/vst, ver pagina-vst.ts) cuando se pulsa
 * «Todos los VST» en el aside. La barra de arriba imita la de un navegador:
 * atrás, delante, recargar y dirección; las páginas se montan en el área de
 * abajo y se destruyen al cambiar o cerrar la ventana. */
import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide';
import { createEl } from '../../utils/dom';
import type { MountedView, RenderContext } from '../../core/lifecycle';
import { crearIcono } from '../../components/ui/icons/crear-icono';
import { montarPaginaVst, type VistaPagina } from './pagina-vst';
import './navegador.css';

const DIRECCION_INICIO = 'wandori.us/vst';

type MontarPagina = (contenedor: HTMLElement, opciones: { signal?: AbortSignal }) => VistaPagina;

/* Rutas que entiende el Navegador. Se añaden aquí las páginas nuevas. */
const PAGINAS: Readonly<Record<string, { direccion: string; montar: MontarPagina }>> = {
  '/vst': { direccion: DIRECCION_INICIO, montar: montarPaginaVst },
};

const RUTA_INICIO = '/vst';

function botonBarra(icono: typeof ArrowLeft, etiqueta: string): HTMLButtonElement {
  const boton = createEl('button', { type: 'button', className: 'navegador__boton' });
  boton.setAttribute('aria-label', etiqueta);
  boton.title = etiqueta;
  boton.appendChild(crearIcono(icono, 16));
  return boton;
}

export function renderNavegador(ctx: RenderContext): MountedView {
  const atras = botonBarra(ArrowLeft, 'Atrás');
  const delante = botonBarra(ArrowRight, 'Delante');
  const recargar = botonBarra(RefreshCw, 'Recargar');
  const direccion = createEl('span', { className: 'navegador__direccion' });
  const barra = createEl('div', { className: 'navegador__barra' }, atras, delante, recargar, direccion);
  const area = createEl('div', { className: 'navegador__pagina' });
  const raiz = createEl('div', { className: 'navegador' }, barra, area);

  const historial: string[] = [RUTA_INICIO];
  let posicion = 0;
  let vista: VistaPagina | null = null;
  let destruida = false;

  const pintarBarra = (): void => {
    const ruta = historial[posicion] ?? RUTA_INICIO;
    direccion.textContent = (PAGINAS[ruta] ?? PAGINAS[RUTA_INICIO]).direccion;
    direccion.title = direccion.textContent;
    atras.disabled = posicion <= 0;
    delante.disabled = posicion >= historial.length - 1;
  };

  const montar = (): void => {
    if (destruida) return;
    vista?.destroy();
    vista = null;
    area.replaceChildren();
    const ruta = historial[posicion] ?? RUTA_INICIO;
    const pagina = PAGINAS[ruta] ?? PAGINAS[RUTA_INICIO];
    vista = pagina.montar(area, { signal: ctx.signal });
    pintarBarra();
  };

  /* Navegación interna (botones y llamadas futuras): recorta el futuro al
   * volver atrás y monta la página de la ruta pedida. */
  const irA = (ruta: string): void => {
    if (!PAGINAS[ruta] || ruta === historial[posicion]) return;
    historial.splice(posicion + 1);
    historial.push(ruta);
    posicion = historial.length - 1;
    montar();
  };

  atras.addEventListener('click', () => {
    if (posicion > 0) { posicion--; montar(); }
  });
  delante.addEventListener('click', () => {
    if (posicion < historial.length - 1) { posicion++; montar(); }
  });
  recargar.addEventListener('click', () => montar());
  void irA;

  const destroy = (): void => {
    if (destruida) return;
    destruida = true;
    ctx.signal.removeEventListener('abort', destroy);
    vista?.destroy();
    vista = null;
    area.replaceChildren();
  };
  ctx.signal.addEventListener('abort', destroy, { once: true });

  montar();

  return { element: raiz, destroy };
}
