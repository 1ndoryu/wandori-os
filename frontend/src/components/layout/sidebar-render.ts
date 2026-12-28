/* wandori.os — Sidebar: pintado del árbol (categorías, listas y enlaces).
 * [por que aparte] `createSidebar` (sidebar.ts) crea el esqueleto y guarda el
 * estado; aquí vive el dibujado para que ninguna función pase del tope del gate. */

import { createEl } from '../../utils/dom';
import { getCurrentPath, navigate } from '../../router';
import { translate, type UiTextKey } from '../../features/i18n/dictionary';
import { siteConfig } from '../../store';
import { sidebarBioText } from '../../features/about/about-content';
import { estadoApp } from '../../features/visibility/store';
import {
  appsVisiblesEnMenu,
  crearBotonTodosVst,
  decorarAside,
  estadoAside,
  modoVisibilidadAsideActivo,
} from './sidebar-visibility';
import type { ContenidoAside, ElementoAside } from './sidebar-content';

export const TOPE_LISTA = 6;

export type ListaId = 'vsts' | 'proyectos' | 'arte' | 'articulos';
export type GrupoId = 'music' | 'programming' | 'art' | 'blog';

/** Estado local del aside: sobrevive a los re-renderizados por ruta/idioma. */
export interface EstadoSidebar {
  contenido: ContenidoAside;
  gruposCerrados: Set<GrupoId>;
  listasExpandidas: Set<ListaId>;
  busqueda: string;
  bio: HTMLElement;
  nav: HTMLElement;
  campoBusqueda: HTMLInputElement;
  botonContraer: HTMLButtonElement;
  botonExpandir: HTMLButtonElement;
  botonBuscar: HTMLButtonElement;
}

/** Vuelve a pintar el árbol con la ruta actual (lo llaman los clics y los stores). */
function redibujar(estado: EstadoSidebar): void {
  renderizarSidebar(estado, getCurrentPath());
}

function esActivo(path: string, destino: string): boolean {
  return destino !== '' && (path === destino || (destino !== '/' && path.startsWith(destino)));
}

function crearEnlace(destino: string, texto: string, path: string): HTMLAnchorElement {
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
function crearAccion(texto: string): HTMLButtonElement {
  return createEl('button', {
    type: 'button',
    className: 'sidebar-nav-link sidebar-accion',
    textContent: texto,
  });
}

/* Lista con tope de 6: pasado el tope, botón final que expande
 * (o recoge). El estado expandido es independiente por lista. */
function agregarLista(
  estado: EstadoSidebar,
  contenedor: HTMLElement,
  id: ListaId,
  elementos: readonly ElementoAside[],
  crearItem: (elemento: ElementoAside) => HTMLElement,
): void {
  /* Con búsqueda activa, la lista se filtra por título (sin aplicar
   * aún el tope: el «Ver más» sigue decidiendo sobre lo filtrado). */
  const consulta = estado.busqueda.trim().toLowerCase();
  const filtrados = consulta === ''
    ? elementos
    : elementos.filter((elemento) => elemento.titulo.toLowerCase().includes(consulta));
  const expandida = estado.listasExpandidas.has(id);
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
      if (expandida) estado.listasExpandidas.delete(id);
      else estado.listasExpandidas.add(id);
      redibujar(estado);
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
  estado: EstadoSidebar,
  id: GrupoId,
  claveTitulo: UiTextKey,
  construir: (cuerpo: HTMLElement) => void,
  asideKey?: string,
): HTMLElement {
  /* Buscando, todo se muestra abierto para no esconder coincidencias. */
  const cerrado = estado.busqueda.trim() === '' ? estado.gruposCerrados.has(id) : false;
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
    if (estado.busqueda.trim() !== '') {
      estado.busqueda = '';
      estado.campoBusqueda.value = '';
    } else if (cerrado) estado.gruposCerrados.delete(id);
    else estado.gruposCerrados.add(id);
    redibujar(estado);
  });
  const cuerpo = createEl('div', { className: 'sidebar-grupo-cuerpo' });
  if (cerrado) cuerpo.hidden = true;
  construir(cuerpo);
  if (asideKey && modoVisibilidadAsideActivo()) {
    const estadoClave = estadoAside(asideKey);
    if (estadoClave !== 'oculto') {
      decorarAside(cabeceraGrupo, 'aside', asideKey, estadoClave, translate(claveTitulo));
    }
  }
  grupo.append(cabeceraGrupo, cuerpo);
  return grupo;
}

function anadirAppsDeMenu(estado: EstadoSidebar, cuerpo: HTMLElement, grupo: 'music' | 'programming'): void {
  for (const app of appsVisiblesEnMenu(grupo, estado.busqueda)) {
    cuerpo.appendChild(crearItemApp(app.title, () => abrirApp(app.id), { id: app.id, requires: app.requires }));
  }
}

function crearGrupos(estado: EstadoSidebar, path: string): HTMLElement[] {
  const grupos: HTMLElement[] = [];
  const estadoGrupoMusic = estadoAside('grupo-music');
  if (estadoGrupoMusic !== 'oculto') {
    grupos.push(crearGrupo(estado, 'music', 'cat.music', (cuerpo) => {
      /* «Todos los VST» abre el Navegador en la página wandori.us/vst: la
       * portada 3D con los instrumentos y sus descargas. Réplica y los
       * productos viven sueltos en esta categoría, sin subgrupo propio. */
      const todos = crearBotonTodosVst(translate('vst.all'), () => abrirApp('navegador'));
      if (todos) cuerpo.appendChild(todos);
      anadirAppsDeMenu(estado, cuerpo, 'music');
      agregarLista(estado, cuerpo, 'vsts', estado.contenido.vsts, (elemento) => {
        const el = crearEnlace(elemento.destino || '/store', elemento.titulo, path);
        decorarAside(el, elemento.kind ?? 'product', elemento.refKey ?? elemento.id, elemento.estado ?? 'publico', elemento.titulo);
        return el;
      });
    }, 'grupo-music'));
  }
  const estadoGrupoProg = estadoAside('grupo-programming');
  if (estadoGrupoProg !== 'oculto') {
    grupos.push(crearGrupo(estado, 'programming', 'cat.programming', (cuerpo) => {
      /* task no es un VST: es una app de productividad y vive en esta categoría. */
      anadirAppsDeMenu(estado, cuerpo, 'programming');
      agregarLista(estado, cuerpo, 'proyectos', estado.contenido.proyectos, (elemento) => {
        const el = crearEnlace(elemento.destino || '/projects', elemento.titulo, path);
        decorarAside(el, elemento.kind ?? 'project', elemento.refKey ?? elemento.id, elemento.estado ?? 'publico', elemento.titulo);
        return el;
      });
    }, 'grupo-programming'));
  }
  const estadoGrupoArt = estadoAside('grupo-art');
  if (estadoGrupoArt !== 'oculto') {
    grupos.push(crearGrupo(estado, 'art', 'cat.art', (cuerpo) => {
      cuerpo.appendChild(crearAccion(translate('music.all')));
      /* Arte es UNA categoría con un solo tope de 6: los archivos de
       * música e imagen comparten lista, sin rótulo intermedio. */
      agregarLista(estado, cuerpo, 'arte', estado.contenido.arte, (elemento) => {
        const el = elemento.destino
          ? crearEnlace(elemento.destino, elemento.titulo, path)
          : crearAccion(elemento.titulo);
        decorarAside(el, elemento.kind ?? 'media', elemento.refKey ?? elemento.id, elemento.estado ?? 'publico', elemento.titulo);
        return el;
      });
    }, 'grupo-art'));
  }
  /* Blog: los archivos de texto (artículos) bajo Arte. */
  const estadoGrupoBlog = estadoAside('grupo-blog');
  if (estadoGrupoBlog !== 'oculto') {
    grupos.push(crearGrupo(estado, 'blog', 'cat.blog', (cuerpo) => {
      agregarLista(estado, cuerpo, 'articulos', estado.contenido.articulos, (elemento) => {
        const el = crearEnlace(elemento.destino, elemento.titulo, path);
        decorarAside(el, elemento.kind ?? 'article', elemento.refKey ?? elemento.id, elemento.estado ?? 'publico', elemento.titulo);
        return el;
      });
    }, 'grupo-blog'));
  }
  return grupos;
}

function crearEnlacesSueltos(path: string): HTMLElement[] {
  const nodos: HTMLElement[] = [];
  const estadoTienda = estadoAside('tienda');
  if (estadoTienda !== 'oculto') {
    const linkTienda = crearEnlace('/store', translate('nav.market'), path);
    decorarAside(linkTienda, 'aside', 'tienda', estadoTienda, translate('nav.market'));
    nodos.push(linkTienda);
  }
  const estadoAbout = estadoAside('about');
  if (estadoAbout !== 'oculto') {
    const linkAbout = crearEnlace('/about', translate('nav.about'), path);
    decorarAside(linkAbout, 'aside', 'about', estadoAbout, translate('nav.about'));
    nodos.push(linkAbout);
  }
  const estadoCorreo = estadoAside('correo');
  if (estadoCorreo !== 'oculto') {
    const correo = createEl('a', {
      href: 'mailto:work@wandori.os',
      className: 'sidebar-nav-link',
      textContent: translate('nav.workInquiries'),
    });
    decorarAside(correo, 'aside', 'correo', estadoCorreo, translate('nav.workInquiries'));
    nodos.push(correo);
  }
  return nodos;
}

/** Bio del aside: sale del about configurado (primer bloque) o del texto i18n. */
export function actualizarBio(estado: EstadoSidebar): void {
  estado.bio.textContent = sidebarBioText(siteConfig.get().aboutContent);
}

/** Rótulos de las herramientas en el idioma activo. */
function aplicarRotulos(estado: EstadoSidebar): void {
  for (const [boton, clave] of [
    [estado.botonContraer, 'sidebar.collapseAll'],
    [estado.botonExpandir, 'sidebar.expandAll'],
    [estado.botonBuscar, 'sidebar.search'],
  ] as const) {
    boton.setAttribute('aria-label', translate(clave));
    boton.title = translate(clave);
  }
  estado.campoBusqueda.placeholder = translate('sidebar.searchPlaceholder');
  estado.campoBusqueda.setAttribute('aria-label', translate('sidebar.search'));
}

/** Pinta el árbol entero: bio, rótulos, las 4 categorías y los enlaces sueltos. */
export function renderizarSidebar(estado: EstadoSidebar, path: string): void {
  actualizarBio(estado);
  aplicarRotulos(estado);
  estado.nav.replaceChildren(...crearGrupos(estado, path), ...crearEnlacesSueltos(path));
}
