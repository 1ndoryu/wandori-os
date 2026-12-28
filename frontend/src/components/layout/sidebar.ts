/* wandori.os — Sidebar Component
 * Árbol estilo mektxt: banda superior fija con la marca (misma altura que
 * la barra del escritorio), bio y categorías colapsables (Music /
 * Programming / Art / Blog) con listas de contenido real acotadas
 * a 6 ítems, y enlaces secundarios sueltos. Todo el texto sale de
 * translate(); el aside se suscribe a localeStore y se re-renderiza al
 * cambiar el idioma (el toggle vivirá fuera del aside). El contenido lo
 * carga sidebar-content desde los servicios públicos: vacío hasta que
 * haya productos, proyectos, media o artículos reales. */

import { ChevronsDownUp, ChevronsUpDown, Globe, Monitor, Moon, Palette, Search, Sun } from 'lucide';
import { createEl, obtenerRaizPortales } from '../../utils/dom';
import { crearIcono } from '../ui/icons/crear-icono';
import { navigate, getCurrentPath, onNavigate } from '../../router';
import { localeStore, setLocale, type Locale } from '../../features/i18n/locale-store';
import { themeStore, type ThemeMode } from '../../features/runtime/sync/theme-store';
import { translate } from '../../features/i18n/dictionary';
import { siteConfig } from '../../store';
import { subscribeArticleEditorSaved } from '../../features/runtime/events/article-editor-events';
import { suscribirVisibilidad } from '../../features/visibility/store';
import { modoVisibilidadAsideActivo } from './sidebar-visibility';
import { CONTENIDO_VACIO, cargarContenidoAside } from './sidebar-content';
import {
  actualizarBio,
  renderizarSidebar,
  type EstadoSidebar,
  type GrupoId,
  type ListaId,
} from './sidebar-render';

/** Modos del selector de tema del pie (los mismos que el panel de Cuenta). */
const TEMAS_SELECTOR: readonly (readonly [ThemeMode, string])[] = [
  ['system', 'Sistema'],
  ['claro', 'Claro'],
  ['oscuro', 'Oscuro'],
  ['analogico', 'Analógico'],
];

/** Idiomas del selector del pie (endonimos: cada uno se lee igual en ambos). */
const IDIOMAS_SELECTOR: readonly (readonly [Locale, string])[] = [
  ['es', 'Español'],
  ['en', 'English'],
];

/** Posiciona un menu del pie como los desplegables del OS: fixed sobre el
 * viewport (el aside tiene overflow hidden y recortaria un absolute),
 * alineado a la izquierda del boton y hacia arriba, con clamp al viewport. */
function posicionarMenuSobre(boton: HTMLElement, menu: HTMLElement): void {
  const r = boton.getBoundingClientRect();
  const viewportW = document.documentElement.clientWidth;
  menu.style.setProperty('--menu-x', `${Math.max(0, Math.min(r.left, viewportW - menu.offsetWidth - 4))}px`);
  menu.style.setProperty('--menu-y', `${Math.max(0, r.top - menu.offsetHeight - 4)}px`);
}

/** Selector de tema del pie: desplegable propio que abre hacia arriba (el
 * pie esta abajo del todo y el popup nativo de un select caeria fuera).
 * Mismos modos que el panel de Cuenta; elegir va por themeStore (source
 * 'user', sincroniza la cuenta) y refleja cambios externos. */
function crearSelectorTema(): HTMLElement {
  const wrap = createEl('div', { className: 'sidebar-tema-wrap' });
  const boton = createEl('button', {
    type: 'button', className: 'sidebar-tema', 'aria-label': 'Tema',
    'aria-haspopup': 'listbox', 'aria-expanded': 'false',
  });
  const menu = createEl('div', { className: 'sidebar-tema-menu', role: 'listbox', 'aria-label': 'Tema' });
  menu.hidden = true; /* createEl no aplica el atributo hidden: se fija por propiedad */
  const iconoTema = createEl('span', { className: 'sidebar-tema-icono' });
  const etiquetaTema = createEl('span', { className: 'sidebar-tema-etiqueta' });
  boton.append(iconoTema, etiquetaTema);
  const opciones = TEMAS_SELECTOR.map(([modo, etiqueta]) => {
    const opcion = createEl('button', {
      type: 'button', className: 'sidebar-tema-opcion', role: 'option',
      'aria-selected': 'false', textContent: etiqueta,
    });
    opcion.addEventListener('click', () => {
      themeStore.set(modo);
      cerrar();
      boton.focus();
    });
    menu.append(opcion);
    return { modo, opcion };
  });
  const etiquetaDe = (mode: ThemeMode): string =>
    TEMAS_SELECTOR.find(([m]) => m === mode)?.[1] ?? mode;
  const iconoDe = (mode: ThemeMode) =>
    mode === 'oscuro' ? Moon : mode === 'analogico' ? Palette : mode === 'system' ? Monitor : Sun;
  const aplicarModo = (mode: ThemeMode): void => {
    etiquetaTema.textContent = etiquetaDe(mode);
    iconoTema.replaceChildren(crearIcono(iconoDe(mode)));
    for (const { modo, opcion } of opciones) {
      opcion.setAttribute('aria-selected', String(modo === mode));
    }
  };
  const cerrar = (): void => {
    menu.hidden = true;
    boton.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', alPunteroFuera, true);
  };
  const alPunteroFuera = (e: PointerEvent): void => {
    if (!wrap.contains(e.target as Node) && !menu.contains(e.target as Node)) cerrar();
  };
  boton.addEventListener('click', () => {
    const abierto = menu.hidden;
    menu.hidden = !abierto;
    boton.setAttribute('aria-expanded', String(abierto));
    if (abierto) {
      posicionarMenuSobre(boton, menu);
      document.addEventListener('pointerdown', alPunteroFuera, true);
    } else document.removeEventListener('pointerdown', alPunteroFuera, true);
  });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) { cerrar(); boton.focus(); }
  });
  aplicarModo(themeStore.get());
  themeStore.subscribeSimple(aplicarModo);
  wrap.append(boton);
  /* Portal del OS: el menu fixed escapa del recorte y del stacking del aside. */
  obtenerRaizPortales().append(menu);
  return wrap;
}

/** Selector de idioma del pie: solo icono; el menu abre hacia arriba como el
 * de tema. Elegir va por setLocale (persiste y re-renderiza el aside). */
function crearSelectorIdioma(): HTMLElement {
  const wrap = createEl('div', { className: 'sidebar-tema-wrap sidebar-idioma-wrap' });
  const boton = createEl('button', {
    type: 'button', className: 'sidebar-tema sidebar-idioma',
    'aria-label': translate('common.language'),
    'aria-haspopup': 'listbox', 'aria-expanded': 'false',
  });
  /* Globe (no Languages): es el que tiene equivalente en el conjunto Mac 1-Bit. */
  boton.append(crearIcono(Globe));
  const menu = createEl('div', { className: 'sidebar-tema-menu sidebar-idioma-menu', role: 'listbox', 'aria-label': translate('common.language') });
  menu.hidden = true;
  const opciones = IDIOMAS_SELECTOR.map(([codigo, etiqueta]) => {
    const opcion = createEl('button', {
      type: 'button', className: 'sidebar-tema-opcion sidebar-idioma-opcion', role: 'option',
      'aria-selected': 'false', textContent: etiqueta,
    });
    opcion.addEventListener('click', () => {
      setLocale(codigo);
      cerrar();
      boton.focus();
    });
    menu.append(opcion);
    return { codigo, opcion };
  });
  const aplicarIdioma = (locale: Locale): void => {
    boton.setAttribute('aria-label', translate('common.language'));
    menu.setAttribute('aria-label', translate('common.language'));
    for (const { codigo, opcion } of opciones) {
      opcion.setAttribute('aria-selected', String(codigo === locale));
    }
  };
  const cerrar = (): void => {
    menu.hidden = true;
    boton.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', alPunteroFuera, true);
  };
  const alPunteroFuera = (e: PointerEvent): void => {
    if (!wrap.contains(e.target as Node) && !menu.contains(e.target as Node)) cerrar();
  };
  boton.addEventListener('click', () => {
    const abierto = menu.hidden;
    menu.hidden = !abierto;
    boton.setAttribute('aria-expanded', String(abierto));
    if (abierto) {
      posicionarMenuSobre(boton, menu);
      document.addEventListener('pointerdown', alPunteroFuera, true);
    } else document.removeEventListener('pointerdown', alPunteroFuera, true);
  });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) { cerrar(); boton.focus(); }
  });
  aplicarIdioma(localeStore.get());
  localeStore.subscribeSimple(aplicarIdioma);
  wrap.append(boton);
  /* Portal del OS: el menu fixed escapa del recorte y del stacking del aside. */
  obtenerRaizPortales().append(menu);
  return wrap;
}

/* Herramientas sobre el árbol (persistentes: no se recrean al
 * re-renderizar, para no perder el foco ni el texto del buscador):
 * contraer todo, expandir todo y buscar. */
function conectarHerramientas(estado: EstadoSidebar, buscador: HTMLElement): void {
  const TODOS_LOS_GRUPOS: readonly GrupoId[] = ['music', 'programming', 'art', 'blog'];
  estado.botonContraer.addEventListener('click', () => {
    for (const grupo of TODOS_LOS_GRUPOS) estado.gruposCerrados.add(grupo);
    renderizarSidebar(estado, getCurrentPath());
  });
  estado.botonExpandir.addEventListener('click', () => {
    estado.gruposCerrados.clear();
    renderizarSidebar(estado, getCurrentPath());
  });
  let buscadorVisible = false;
  estado.botonBuscar.addEventListener('click', () => {
    buscadorVisible = !buscadorVisible;
    buscador.hidden = !buscadorVisible;
    if (!buscadorVisible) {
      estado.busqueda = '';
      estado.campoBusqueda.value = '';
    }
    renderizarSidebar(estado, getCurrentPath());
    if (buscadorVisible) estado.campoBusqueda.focus();
  });
  estado.campoBusqueda.addEventListener('input', () => {
    estado.busqueda = estado.campoBusqueda.value;
    renderizarSidebar(estado, getCurrentPath());
  });
}

/* Contenido real: al resolver, se re-renderiza con lo ya publicado
 * (si una fuente falla, su lista queda vacía). Las respuestas viejas se
 * descartan si llega otra recarga antes. */
function conectarRecarga(estado: EstadoSidebar, sidebar: HTMLElement): void {
  let recargaSeq = 0;
  function recargarContenido(): void {
    const seq = ++recargaSeq;
    void cargarContenidoAside(modoVisibilidadAsideActivo())
      .then((cargado) => {
        if (seq !== recargaSeq) return;
        estado.contenido = cargado;
        renderizarSidebar(estado, getCurrentPath());
      })
      .catch(() => {
        if (seq === recargaSeq) renderizarSidebar(estado, getCurrentPath());
      });
  }
  recargarContenido();
  /* Los artículos publicados/eliminados desde Admin o el editor se reflejan
   * en Blog sin recargar la página. El oyente se da de baja al desmontar. */
  const desuscribirArticulos = subscribeArticleEditorSaved(() => {
    if (!sidebar.isConnected) {
      desuscribirArticulos();
      return;
    }
    recargarContenido();
  });
  /* VIS-2026-12-28: el modo visibilidad o un cambio de estado recarga listas. */
  const desuscribirVisibilidad = suscribirVisibilidad(() => {
    if (!sidebar.isConnected) {
      desuscribirVisibilidad();
      return;
    }
    recargarContenido();
  });
}

export function createSidebar(): HTMLElement {
  const sidebar = createEl('aside', { className: 'sidebar' });

  /* Separador superior fijo (34px, fuera del scroll): nombre de la página.
   * El border-right del aside lo despega de la barra del escritorio. */
  const cabecera = createEl('div', { className: 'sidebar-cabecera' });
  const marca = createEl('a', { href: '/', className: 'sidebar-marca', textContent: 'wandori.us' });
  marca.addEventListener('click', (e) => {
    e.preventDefault();
    navigate('/');
  });
  cabecera.appendChild(marca);

  const scroll = createEl('div', { className: 'sidebar-scroll' });
  const bio = createEl('p', { className: 'sidebar-bio' });
  const nav = createEl('nav', { className: 'sidebar-nav' });

  const herramientas = createEl('div', { className: 'sidebar-herramientas' });
  const botonContraer = createEl('button', { type: 'button', className: 'sidebar-herramienta' });
  botonContraer.appendChild(crearIcono(ChevronsDownUp, 16));
  const botonExpandir = createEl('button', { type: 'button', className: 'sidebar-herramienta' });
  botonExpandir.appendChild(crearIcono(ChevronsUpDown, 16));
  const botonBuscar = createEl('button', { type: 'button', className: 'sidebar-herramienta' });
  botonBuscar.appendChild(crearIcono(Search, 16));
  herramientas.append(botonContraer, botonExpandir, botonBuscar);

  const buscador = createEl('div', { className: 'sidebar-buscador' });
  buscador.hidden = true;
  const campoBusqueda = createEl('input', { type: 'search', className: 'sidebar-buscador-campo' });
  buscador.appendChild(campoBusqueda);
  scroll.append(bio, herramientas, buscador, nav);

  const estado: EstadoSidebar = {
    contenido: CONTENIDO_VACIO,
    gruposCerrados: new Set<GrupoId>(),
    listasExpandidas: new Set<ListaId>(),
    busqueda: '',
    bio,
    nav,
    campoBusqueda,
    botonContraer,
    botonExpandir,
    botonBuscar,
  };
  conectarHerramientas(estado, buscador);
  siteConfig.subscribeSimple(() => actualizarBio(estado));
  renderizarSidebar(estado, getCurrentPath());
  conectarRecarga(estado, sidebar);
  onNavigate((path) => renderizarSidebar(estado, path));
  /* El toggle de idioma vivirá fuera del aside: al cambiar el store, el
   * aside se re-renderiza con los textos del nuevo locale. */
  localeStore.subscribeSimple(() => renderizarSidebar(estado, getCurrentPath()));

  /* Pie fijo a la altura de la barra de tareas: selector de tema. Cambiarlo
   * va por themeStore (source 'user'), que sincroniza la preferencia de cuenta. */
  const pie = createEl('footer', { className: 'sidebar-pie' });
  pie.append(
    crearSelectorTema(),
    createEl('span', { className: 'sidebar-pie-separador', 'aria-hidden': 'true' }),
    crearSelectorIdioma(),
  );
  sidebar.append(cabecera, scroll, pie);
  return sidebar;
}
