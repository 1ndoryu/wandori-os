/* wandori.os — Sidebar Component
 * Árbol estilo mektxt: banda superior fija con la marca (misma altura que
 * la barra del escritorio), bio y categorías colapsables (Music /
 * Programming / Art / Blog) con listas de contenido real acotadas
 * a 6 ítems, y enlaces secundarios sueltos. Todo el texto sale de
 * translate(); el aside se suscribe a localeStore y se re-renderiza al
 * cambiar el idioma (el toggle vivirá fuera del aside). El contenido lo
 * carga sidebar-content desde los servicios públicos: vacío hasta que
 * haya productos, proyectos, media o artículos reales. */

import { ChevronsDownUp, ChevronsUpDown, Search } from 'lucide';
import { createEl } from '../../utils/dom';
import { crearIcono } from '../ui/icons/crear-icono';
import { navigate, getCurrentPath, onNavigate } from '../../router';
import { localeStore } from '../../features/i18n/locale-store';
import { AppRegistry } from '../../features/runtime/apps/app-registry';
import { themeStore, type ThemeMode } from '../../features/runtime/sync/theme-store';
import { translate, type UiTextKey } from '../../features/i18n/dictionary';
import {
  CONTENIDO_VACIO,
  cargarContenidoAside,
  type ContenidoAside,
  type ElementoAside,
} from './sidebar-content';

/** Compatibilidad: admin-articles lo importaba para invalidar la caché de
 * artículos del aside. Las entradas de artículos ya no se pintan aquí,
 * así que no queda nada que invalidar. */
export function clearArticleCache(): void {}

const TOPE_LISTA = 6;

/** Modos del selector de tema del pie (los mismos que el panel de Cuenta). */
const TEMAS_SELECTOR: readonly (readonly [ThemeMode, string])[] = [
  ['system', 'Sistema'],
  ['claro', 'Claro'],
  ['oscuro', 'Oscuro'],
  ['analogico', 'Analógico'],
];

type ListaId = 'vsts' | 'proyectos' | 'arte' | 'articulos';
type GrupoId = 'music' | 'programming' | 'art' | 'blog';

/** Selector de tema del pie: mismos modos que el panel de Cuenta; cambiarlo
 * va por themeStore (source 'user'), que sincroniza la cuenta, y refleja
 * cambios externos (boton de tema, panel, sync). */
function crearSelectorTema(): HTMLSelectElement {
  const selector = createEl('select', { className: 'sidebar-tema', 'aria-label': 'Tema' });
  for (const [modo, etiqueta] of TEMAS_SELECTOR) {
    selector.append(createEl('option', { value: modo, textContent: etiqueta }));
  }
  selector.value = themeStore.get();
  selector.addEventListener('change', () => themeStore.set(selector.value as ThemeMode));
  themeStore.subscribeSimple((mode) => {
    if (selector.value !== mode) selector.value = mode;
  });
  return selector;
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
  function crearItemApp(titulo: string, alAbrir: () => void): HTMLButtonElement {
    const boton = createEl('button', { type: 'button', className: 'sidebar-nav-link sidebar-accion sidebar-app' });
    boton.append(createEl('span', { textContent: titulo }));
    boton.addEventListener('click', alAbrir);
    return boton;
  }

  function crearGrupo(
    id: GrupoId,
    claveTitulo: UiTextKey,
    construir: (cuerpo: HTMLElement) => void,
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

  function renderizar(path: string): void {
    bio.textContent = translate('sidebar.bio');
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
      const consulta = busqueda.trim().toLowerCase();
      for (const app of AppRegistry.getAll()) {
        if (!app.enMenuAplicaciones) continue;
        if ((app.grupoAside ?? 'music') !== grupo) continue;
        if (consulta && !app.title.toLowerCase().includes(consulta)) continue;
        cuerpo.appendChild(crearItemApp(app.title, () => abrirApp(app.id)));
      }
    };

    const grupoMusic = crearGrupo('music', 'cat.music', (cuerpo) => {
      /* «Todos los VST» abre el Navegador en la página wandori.us/vst: la
       * portada 3D con los instrumentos y sus descargas. Réplica y los
       * productos viven sueltos en esta categoría, sin subgrupo propio. */
      const todos = createEl('button', {
        type: 'button',
        className: 'sidebar-nav-link sidebar-accion',
        textContent: translate('vst.all'),
      });
      todos.addEventListener('click', () => abrirApp('navegador'));
      cuerpo.appendChild(todos);
      anadirAppsDeMenu(cuerpo, 'music');
      agregarLista(cuerpo, 'vsts', contenido.vsts, (elemento) =>
        enlace(elemento.destino || '/store', elemento.titulo, path),
      );
    });

    const grupoProgramacion = crearGrupo('programming', 'cat.programming', (cuerpo) => {
      /* task no es un VST: es una app de productividad y vive en esta categoría. */
      anadirAppsDeMenu(cuerpo, 'programming');
      agregarLista(cuerpo, 'proyectos', contenido.proyectos, (elemento) =>
        enlace(elemento.destino || '/projects', elemento.titulo, path),
      );
    });

    const grupoArte = crearGrupo('art', 'cat.art', (cuerpo) => {
      cuerpo.appendChild(accion(translate('music.all')));
      /* Arte es UNA categoría con un solo tope de 6: los archivos de
       * música e imagen comparten lista, sin rótulo intermedio. */
      agregarLista(cuerpo, 'arte', contenido.arte, (elemento) =>
        elemento.destino ? enlace(elemento.destino, elemento.titulo, path) : accion(elemento.titulo),
      );
    });

    /* Blog: los archivos de texto (artículos) bajo Arte. */
    const grupoBlog = crearGrupo('blog', 'cat.blog', (cuerpo) => {
      agregarLista(cuerpo, 'articulos', contenido.articulos, (elemento) =>
        enlace(elemento.destino, elemento.titulo, path),
      );
    });

    const correo = createEl('a', {
      href: 'mailto:work@wandori.os',
      className: 'sidebar-nav-link',
      textContent: translate('nav.workInquiries'),
    });

    nav.replaceChildren(
      grupoMusic,
      grupoProgramacion,
      grupoArte,
      grupoBlog,
      enlace('/store', translate('nav.market'), path),
      enlace('/about', translate('nav.about'), path),
      correo,
    );
  }

  renderizar(getCurrentPath());
  /* Contenido real: al resolver, se re-renderiza con lo ya publicado
   * (si una fuente falla, su lista queda vacía). */
  void cargarContenidoAside()
    .then((cargado) => {
      contenido = cargado;
      renderizar(getCurrentPath());
    })
    .catch(() => renderizar(getCurrentPath()));
  onNavigate((path) => renderizar(path));
  /* El toggle de idioma vivirá fuera del aside: al cambiar el store, el
   * aside se re-renderiza con los textos del nuevo locale. */
  localeStore.subscribeSimple(() => renderizar(getCurrentPath()));

  /* Pie fijo a la altura de la barra de tareas: selector de tema. Cambiarlo
   * va por themeStore (source 'user'), que sincroniza la preferencia de cuenta. */
  const pie = createEl('footer', { className: 'sidebar-pie' });
  pie.append(crearSelectorTema());
  sidebar.append(cabecera, scroll, pie);
  return sidebar;
}
