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
import { translate, type UiTextKey } from '../../features/i18n/dictionary';
import { siteConfig } from '../../store';
import { sidebarBioText } from '../../features/about/about-content';
import { subscribeArticleEditorSaved } from '../../features/runtime/events/article-editor-events';
import { estadoApp, suscribirVisibilidad } from '../../features/visibility/store';
import {
  appsVisiblesEnMenu,
  crearBotonTodosVst,
  decorarAside,
  estadoAside,
  modoVisibilidadAsideActivo,
} from './sidebar-visibility';
import {
  CONTENIDO_VACIO,
  cargarContenidoAside,
  type ContenidoAside,
  type ElementoAside,
} from './sidebar-content';

const TOPE_LISTA = 6;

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

type ListaId = 'vsts' | 'proyectos' | 'arte' | 'articulos';
type GrupoId = 'music' | 'programming' | 'art' | 'blog';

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

function esActivo(path: string, destino: string): boolean {
  return destino !== '' && (path === destino || (destino !== '/' && path.startsWith(destino)));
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

  /* Herramientas sobre el árbol (persistentes: no se recrean al
   * re-renderizar, para no perder el foco ni el texto del buscador):
   * contraer todo, expandir todo y buscar. */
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

  /* Estado local del aside: sobrevive a los re-renderizados por ruta/idioma. */
  let contenido: ContenidoAside = CONTENIDO_VACIO;
  const gruposCerrados = new Set<GrupoId>();
  const listasExpandidas = new Set<ListaId>();
  const TODOS_LOS_GRUPOS: readonly GrupoId[] = ['music', 'programming', 'art', 'blog'];
  let busqueda = '';
  let buscadorVisible = false;

  function enlace(destino: string, texto: string, path: string): HTMLAnchorElement {
    const a = createEl('a', { href: destino, className: 'sidebar-nav-link', textContent: texto });
    if (esActivo(path, destino)) a.classList.add('activo');
    a.addEventListener('click', (e) => {
      e.preventDefault();
      navigate(destino);
    });
    return a;
  }

  /* Ítem inerte (archivo de música): botón sin acción hasta que el
   * reproductor real viva fuera del aside. */
  function accion(texto: string): HTMLButtonElement {
    return createEl('button', {
      type: 'button',
      className: 'sidebar-nav-link sidebar-accion',
      textContent: texto,
    });
  }

  /* Lista con tope de 6: pasado el tope, botón final que expande
   * (o recoge). El estado expandido es independiente por lista. */
  function agregarLista(
    contenedor: HTMLElement,
    id: ListaId,
    elementos: readonly ElementoAside[],
    crearItem: (elemento: ElementoAside) => HTMLElement,
  ): void {
    /* Con búsqueda activa, la lista se filtra por título (sin aplicar
     * aún el tope: el «Ver más» sigue decidiendo sobre lo filtrado). */
    const consulta = busqueda.trim().toLowerCase();
    const filtrados = consulta === ''
      ? elementos
      : elementos.filter((elemento) => elemento.titulo.toLowerCase().includes(consulta));
    const expandida = listasExpandidas.has(id);
    const visibles = expandida ? filtrados : filtrados.slice(0, TOPE_LISTA);
    for (const elemento of visibles) contenedor.appendChild(crearItem(elemento));
    if (filtrados.length > TOPE_LISTA) {
      const resto = filtrados.length - TOPE_LISTA;
      const boton = createEl('button', {
        type: 'button',
        className: 'sidebar-ver-mas',
        textContent: expandida ? translate('common.showLess') : translate('common.showMore') + ' (+' + resto + ')',
      });
      boton.addEventListener('click', () => {
        if (expandida) listasExpandidas.delete(id);
        else listasExpandidas.add(id);
        renderizar(getCurrentPath());
      });
      contenedor.appendChild(boton);
    }
  }

  /* Abre una app registrada (p. ej. Réplica embebida) igual que el menú Aplicaciones:
   * importación diferida para no arrastrar el adapter al bundle inicial del aside. */
  function abrirApp(appId: string, params?: Record<string, string>): void {
    void import('../../features/runtime/session/route-app-adapter')
      .then((adapter) => adapter.openAppWindow(appId, params))
      .catch((error: unknown) => { console.error('[aside] no se pudo abrir la aplicación', error); });
  }

  /* Sin icono junto al título (2026-12-25): el árbol se lee solo con
   * texto, alineado con el resto de ítems, como la referencia. */
  function crearItemApp(titulo: string, alAbrir: () => void, app?: { id: string; requires: string }): HTMLButtonElement {
    const boton = createEl('button', { type: 'button', className: 'sidebar-nav-link sidebar-accion sidebar-app' });
    boton.append(createEl('span', { textContent: titulo }));
    boton.addEventListener('click', alAbrir);
    if (app && modoVisibilidadAsideActivo()) {
      decorarAside(boton, 'app', app.id, estadoApp(app), titulo);
    }
    return boton;
  }

  function crearGrupo(
    id: GrupoId,
    claveTitulo: UiTextKey,
    construir: (cuerpo: HTMLElement) => void,
    asideKey?: string,
  ): HTMLElement {
    /* Buscando, todo se muestra abierto para no esconder coincidencias. */
    const cerrado = busqueda.trim() === '' ? gruposCerrados.has(id) : false;
    const grupo = createEl('div', { className: 'sidebar-grupo' });
    const cabeceraGrupo = createEl('button', {
      type: 'button',
      className: 'sidebar-categoria',
      'aria-expanded': cerrado ? 'false' : 'true',
    });
    /* El signo va en su propio span para pintarlo del color principal;
     * el textContent del botón sigue siendo «[–] Título». */
    cabeceraGrupo.append(
      createEl('span', { className: 'sidebar-categoria-signo', textContent: cerrado ? '[+]' : '[–]' }),
      document.createTextNode(' ' + translate(claveTitulo)),
    );
    cabeceraGrupo.addEventListener('click', () => {
      if (busqueda.trim() !== '') {
        busqueda = '';
        campoBusqueda.value = '';
      } else if (cerrado) gruposCerrados.delete(id);
      else gruposCerrados.add(id);
      renderizar(getCurrentPath());
    });
    const cuerpo = createEl('div', { className: 'sidebar-grupo-cuerpo' });
    if (cerrado) cuerpo.hidden = true;
    construir(cuerpo);
    if (asideKey && modoVisibilidadAsideActivo()) {
      const estado = estadoAside(asideKey);
      if (estado !== 'oculto') {
        decorarAside(cabeceraGrupo, 'aside', asideKey, estado, translate(claveTitulo));
      }
    }
    grupo.append(cabeceraGrupo, cuerpo);
    return grupo;
  }

  botonContraer.addEventListener('click', () => {
    for (const grupo of TODOS_LOS_GRUPOS) gruposCerrados.add(grupo);
    renderizar(getCurrentPath());
  });
  botonExpandir.addEventListener('click', () => {
    gruposCerrados.clear();
    renderizar(getCurrentPath());
  });
  botonBuscar.addEventListener('click', () => {
    buscadorVisible = !buscadorVisible;
    buscador.hidden = !buscadorVisible;
    if (!buscadorVisible) {
      busqueda = '';
      campoBusqueda.value = '';
    }
    renderizar(getCurrentPath());
    if (buscadorVisible) campoBusqueda.focus();
  });
  campoBusqueda.addEventListener('input', () => {
    busqueda = campoBusqueda.value;
    renderizar(getCurrentPath());
  });

  /* La bio del aside sale del about configurado (primer bloque) o del texto i18n. */
  function actualizarBio(): void {
    bio.textContent = sidebarBioText(siteConfig.get().aboutContent);
  }
  siteConfig.subscribeSimple(actualizarBio);

  function renderizar(path: string): void {
    actualizarBio();
    /* Rótulos de las herramientas en el idioma activo. */
    for (const [boton, clave] of [
      [botonContraer, 'sidebar.collapseAll'],
      [botonExpandir, 'sidebar.expandAll'],
      [botonBuscar, 'sidebar.search'],
    ] as const) {
      boton.setAttribute('aria-label', translate(clave));
      boton.title = translate(clave);
    }
    campoBusqueda.placeholder = translate('sidebar.searchPlaceholder');
    campoBusqueda.setAttribute('aria-label', translate('sidebar.search'));

    /* Apps del menú Aplicaciones repartidas por categoría: los VST en Música;
     * una app declarada en programming (task) no se lista entre los VST. */
    const anadirAppsDeMenu = (cuerpo: HTMLElement, grupo: 'music' | 'programming') => {
      for (const app of appsVisiblesEnMenu(grupo, busqueda)) {
        cuerpo.appendChild(crearItemApp(app.title, () => abrirApp(app.id), { id: app.id, requires: app.requires }));
      }
    };

    const estadoGrupoMusic = estadoAside('grupo-music');
    const grupoMusic = estadoGrupoMusic === 'oculto' ? null : crearGrupo('music', 'cat.music', (cuerpo) => {
      /* «Todos los VST» abre el Navegador en la página wandori.us/vst: la
       * portada 3D con los instrumentos y sus descargas. Réplica y los
       * productos viven sueltos en esta categoría, sin subgrupo propio. */
      const todos = crearBotonTodosVst(translate('vst.all'), () => abrirApp('navegador'));
      if (todos) cuerpo.appendChild(todos);
      anadirAppsDeMenu(cuerpo, 'music');
      agregarLista(cuerpo, 'vsts', contenido.vsts, (elemento) => {
        const el = enlace(elemento.destino || '/store', elemento.titulo, path);
        decorarAside(el, elemento.kind ?? 'product', elemento.refKey ?? elemento.id, elemento.estado ?? 'publico', elemento.titulo);
        return el;
      });
    }, 'grupo-music');

    const estadoGrupoProg = estadoAside('grupo-programming');
    const grupoProgramacion = estadoGrupoProg === 'oculto' ? null : crearGrupo('programming', 'cat.programming', (cuerpo) => {
      /* task no es un VST: es una app de productividad y vive en esta categoría. */
      anadirAppsDeMenu(cuerpo, 'programming');
      agregarLista(cuerpo, 'proyectos', contenido.proyectos, (elemento) => {
        const el = enlace(elemento.destino || '/projects', elemento.titulo, path);
        decorarAside(el, elemento.kind ?? 'project', elemento.refKey ?? elemento.id, elemento.estado ?? 'publico', elemento.titulo);
        return el;
      });
    }, 'grupo-programming');

    const estadoGrupoArt = estadoAside('grupo-art');
    const grupoArte = estadoGrupoArt === 'oculto' ? null : crearGrupo('art', 'cat.art', (cuerpo) => {
      cuerpo.appendChild(accion(translate('music.all')));
      /* Arte es UNA categoría con un solo tope de 6: los archivos de
       * música e imagen comparten lista, sin rótulo intermedio. */
      agregarLista(cuerpo, 'arte', contenido.arte, (elemento) => {
        const el = elemento.destino
          ? enlace(elemento.destino, elemento.titulo, path)
          : accion(elemento.titulo);
        decorarAside(el, elemento.kind ?? 'media', elemento.refKey ?? elemento.id, elemento.estado ?? 'publico', elemento.titulo);
        return el;
      });
    }, 'grupo-art');

    /* Blog: los archivos de texto (artículos) bajo Arte. */
    const estadoGrupoBlog = estadoAside('grupo-blog');
    const grupoBlog = estadoGrupoBlog === 'oculto' ? null : crearGrupo('blog', 'cat.blog', (cuerpo) => {
      agregarLista(cuerpo, 'articulos', contenido.articulos, (elemento) => {
        const el = enlace(elemento.destino, elemento.titulo, path);
        decorarAside(el, elemento.kind ?? 'article', elemento.refKey ?? elemento.id, elemento.estado ?? 'publico', elemento.titulo);
        return el;
      });
    }, 'grupo-blog');

    const nodosNav: HTMLElement[] = [];
    if (grupoMusic) nodosNav.push(grupoMusic);
    if (grupoProgramacion) nodosNav.push(grupoProgramacion);
    if (grupoArte) nodosNav.push(grupoArte);
    if (grupoBlog) nodosNav.push(grupoBlog);

    const estadoTienda = estadoAside('tienda');
    if (estadoTienda !== 'oculto') {
      const linkTienda = enlace('/store', translate('nav.market'), path);
      decorarAside(linkTienda, 'aside', 'tienda', estadoTienda, translate('nav.market'));
      nodosNav.push(linkTienda);
    }
    const estadoAbout = estadoAside('about');
    if (estadoAbout !== 'oculto') {
      const linkAbout = enlace('/about', translate('nav.about'), path);
      decorarAside(linkAbout, 'aside', 'about', estadoAbout, translate('nav.about'));
      nodosNav.push(linkAbout);
    }
    const estadoCorreo = estadoAside('correo');
    if (estadoCorreo !== 'oculto') {
      const correo = createEl('a', {
        href: 'mailto:work@wandori.os',
        className: 'sidebar-nav-link',
        textContent: translate('nav.workInquiries'),
      });
      decorarAside(correo, 'aside', 'correo', estadoCorreo, translate('nav.workInquiries'));
      nodosNav.push(correo);
    }
    nav.replaceChildren(...nodosNav);
  }

  renderizar(getCurrentPath());
  /* Contenido real: al resolver, se re-renderiza con lo ya publicado
   * (si una fuente falla, su lista queda vacía). Las respuestas viejas se
   * descartan si llega otra recarga antes. */
  let recargaSeq = 0;
  function recargarContenido(): void {
    const seq = ++recargaSeq;
    void cargarContenidoAside(modoVisibilidadAsideActivo())
      .then((cargado) => {
        if (seq !== recargaSeq) return;
        contenido = cargado;
        renderizar(getCurrentPath());
      })
      .catch(() => {
        if (seq === recargaSeq) renderizar(getCurrentPath());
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
  onNavigate((path) => renderizar(path));
  /* El toggle de idioma vivirá fuera del aside: al cambiar el store, el
   * aside se re-renderiza con los textos del nuevo locale. */
  localeStore.subscribeSimple(() => renderizar(getCurrentPath()));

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
