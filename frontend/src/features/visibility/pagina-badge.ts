/* wandori.os - Indicador y menu de visibilidad de la pagina actual (VIS-2026-12-28).
 * Solo aparece en modo visibilidad (admin). En las paginas SPA con clave en
 * PAGINAS muestra una insignia flotante; clic o clic derecho abre el menu
 * para hacer la pagina publica o privada (scope 'page'). */

import { createEl, obtenerRaizPortales } from '../../utils/dom';
import { onNavigate } from '../../router';
import { authStore } from '../../store';
import { aplicarAtributosVisibilidad, limpiarVisibilidad, TEXTO_ESTADO } from './insignia';
import { enlazarMenuVisibilidad, abrirMenuVisibilidad } from './menu';
import {
  esAdminActual,
  estaOculta,
  itemDeCatalogo,
  modoVisibilidadStore,
  suscribirVisibilidad,
} from './store';
import type { EstadoVisibilidad } from './registro';
import { crearChipModoVisibilidad } from './boton-modo';

/** Rutas SPA con clave de pagina en el registro (backend visibility_svc). */
const PAGINAS: Readonly<Record<string, string>> = {
  '/': 'Inicio',
  '/store': 'Tienda',
  '/projects': 'Proyectos',
  '/gallery': 'Galería',
  '/about': 'About',
};

function rutaActualNormalizada(): string {
  const ruta = window.location.pathname.replace(/\/+$/, '');
  return ruta === '' ? '/' : ruta;
}

function estadoDePagina(key: string): EstadoVisibilidad {
  const item = itemDeCatalogo('page', key);
  if (item) return item.estado;
  return estaOculta('page', key) ? 'privado' : 'publico';
}

export function crearBadgePaginaVisibilidad(): { element: HTMLButtonElement; destroy: () => void } {
  const boton = createEl('button', {
    type: 'button',
    className: 'visibilidad-pagina',
    'aria-label': 'Visibilidad de la página',
  });
  boton.hidden = true;
  const texto = createEl('span', { className: 'visibilidad-pagina__texto' });
  boton.appendChild(texto);

  const sync = (): void => {
    const key = rutaActualNormalizada();
    const titulo = PAGINAS[key];
    const visible = titulo !== undefined && esAdminActual() && modoVisibilidadStore.get();
    if (!visible) {
      boton.hidden = true;
      delete boton.dataset.paginaKey;
      limpiarVisibilidad(boton);
      return;
    }
    const estado = estadoDePagina(key);
    boton.hidden = false;
    boton.dataset.paginaKey = key;
    texto.textContent = titulo;
    boton.setAttribute('aria-label', 'Página ' + titulo + '. ' + TEXTO_ESTADO[estado]);
    boton.title = 'Página ' + titulo + ' · ' + TEXTO_ESTADO[estado];
    aplicarAtributosVisibilidad(boton, 'page', key, estado);
  };

  const abrirConClic = (): void => {
    const key = boton.dataset.paginaKey;
    if (!key) return;
    const r = boton.getBoundingClientRect();
    abrirMenuVisibilidad(
      { kind: 'page', key, title: PAGINAS[key], estado: estadoDePagina(key) },
      { clientX: r.left, clientY: r.top },
    );
  };
  const alHacerClic = (e: MouseEvent): void => {
    e.preventDefault();
    abrirConClic();
  };
  boton.addEventListener('click', alHacerClic);
  const desenlazarMenu = enlazarMenuVisibilidad(boton, () => {
    const key = boton.dataset.paginaKey;
    if (!key) return null;
    const estado = estadoDePagina(key);
    return {
      kind: 'page',
      key,
      title: PAGINAS[key] ?? key,
      estado,
      esPublico: estado === 'publico',
    };
  });
  const desuscribirVisibilidad = suscribirVisibilidad(sync);
  const desuscribirAuth = authStore.subscribeSimple(sync);
  const desuscribirNav = onNavigate(() => sync());
  sync();

  return {
    element: boton,
    destroy: () => {
      boton.removeEventListener('click', alHacerClic);
      desenlazarMenu();
      desuscribirVisibilidad();
      desuscribirAuth();
      desuscribirNav();
      boton.remove();
    },
  };
}

/** Monta el chip recordatorio y la insignia de pagina (una vez, en el arranque). */
export function montarIndicadoresVisibilidad(): () => void {
  const chip = crearChipModoVisibilidad();
  const badge = crearBadgePaginaVisibilidad();
  const raiz = obtenerRaizPortales();
  raiz.append(chip.element, badge.element);
  return () => {
    chip.destroy();
    badge.destroy();
  };
}
