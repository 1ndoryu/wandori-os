/* wandori.os - Store del modo visibilidad (VIS-2026-12-28).
 * modoVisibilidadStore: por sesion, no persiste.
 * visibilidadStore: claves ocultas publicas + catalogo admin (solo en modo).
 * alternarVisibilidad: unico camino de escritura para todos los tipos. */

import { authStore, createStore } from '../../store';
import { showToast } from '../../components/ui/toast';
import { publishArticleEditorSaved } from '../runtime/events/article-editor-events';
import { publishProjectEditorSaved } from '../runtime/events/project-editor-events';
import { publishProductEditorSaved } from '../runtime/events/product-editor-events';
import {
  getCatalogoAdmin,
  getOcultas,
  patchMediaVisibility,
  patchPluginStatus,
  patchSiteVisibilidad,
} from './api';
import {
  esAppSoloAdmin,
  OCULTAS_VACIAS,
  type CatalogoVisibilidad,
  type EstadoVisibilidad,
  type ItemVisibilidad,
  type OcultasPublicas,
  type ScopeSitio,
} from './registro';

export interface VisibilidadState {
  readonly ocultas: OcultasPublicas;
  readonly catalogo: CatalogoVisibilidad | null;
  readonly cargandoCatalogo: boolean;
}

export const modoVisibilidadStore = createStore<boolean>(false);
/* El dataset del body refleja siempre el modo (cualquier via de cambio). */
modoVisibilidadStore.subscribeSimple((activo) => documentoAplicarModo(activo));
export const visibilidadStore = createStore<VisibilidadState>({
  ocultas: OCULTAS_VACIAS,
  catalogo: null,
  cargandoCatalogo: false,
});

export function esAdminActual(): boolean {
  return authStore.get().capability === 'admin';
}

export async function cargarOcultas(): Promise<void> {
  try {
    const ocultas = await getOcultas();
    visibilidadStore.update((s) => ({ ...s, ocultas }));
  } catch {
    /* Sin backend o sin sesion: todo publico, como hasta ahora. */
  }
}

export async function cargarCatalogoAdmin(): Promise<CatalogoVisibilidad | null> {
  if (!esAdminActual()) return null;
  visibilidadStore.update((s) => ({ ...s, cargandoCatalogo: true }));
  try {
    const catalogo = await getCatalogoAdmin();
    visibilidadStore.update((s) => ({ ...s, catalogo, cargandoCatalogo: false }));
    return catalogo;
  } catch (error) {
    visibilidadStore.update((s) => ({ ...s, cargandoCatalogo: false }));
    console.warn('[visibilidad] no se pudo cargar el catalogo admin', error);
    throw error;
  }
}

export function estaOculta(scope: ScopeSitio, key: string): boolean {
  const ocultas = visibilidadStore.get().ocultas;
  if (scope === 'app') return ocultas.apps.includes(key);
  if (scope === 'aside') return ocultas.aside.includes(key);
  return ocultas.pages.includes(key);
}

/* Apps cuyo acceso publico depende de una pagina (clave page). */
const PAGINA_POR_APP: Readonly<Record<string, string>> = {
  store: '/store',
  projects: '/projects',
  about: '/about',
  finder: '/gallery',
};

/** App del OS privada si su clave site, su plugin VST o su pagina estan ocultos. */
export function estaAppOculta(appId: string): boolean {
  const ocultas = visibilidadStore.get().ocultas;
  const pagina = PAGINA_POR_APP[appId];
  return ocultas.apps.includes(appId)
    || ocultas.plugins.includes(appId)
    || (pagina !== undefined && ocultas.pages.includes(pagina));
}

export function estadoApp(app: { readonly id: string; readonly requires: string }): EstadoVisibilidad {
  /* El contrato manda sobre el requires de desarrollo: una app fija de
   * administracion nunca se ofrece al publico aunque en localhost abra. */
  if (esAppSoloAdmin(app.id) || app.requires !== 'public') return 'solo_admin';
  return estaAppOculta(app.id) ? 'privado' : 'publico';
}

/** Decide si la sesion puede abrir la app (respeta privacidad y modo). */
export function puedeAbrirApp(app: { readonly id: string; readonly requires: string }): boolean {
  const estado = estadoApp(app);
  if (estado === 'publico') return true;
  if (estado === 'solo_admin') return esAdminActual();
  return esAdminActual() && modoVisibilidadStore.get();
}

/** Decide si una app se pinta en una superficie (menu, aside, launcher). */
export function appVisibleEnSuperficie(app: { readonly id: string; readonly requires: string }): boolean {
  const estado = estadoApp(app);
  if (estado === 'publico') return true;
  if (!esAdminActual()) return false;
  if (estado === 'solo_admin') return true;
  return modoVisibilidadStore.get();
}

export function itemDeCatalogo(kind: string, key: string): ItemVisibilidad | null {
  const items = visibilidadStore.get().catalogo?.items ?? [];
  return items.find((i) => i.kind === kind && i.key === key) ?? null;
}

export function estadoDeItem(kind: string, key: string, fallback: EstadoVisibilidad = 'publico'): EstadoVisibilidad {
  return itemDeCatalogo(kind, key)?.estado ?? fallback;
}

/* === Evento de dominio para refrescar superficies === */

export interface CambioVisibilidad {
  readonly kind: string;
  readonly key: string;
  readonly esPublico: boolean;
  readonly title?: string;
}

const EVENTO_CAMBIO = 'visibilidad:cambiada';

export function onVisibilidadCambiada(listener: (cambio: CambioVisibilidad) => void): () => void {
  const handler = (e: Event): void => {
    listener((e as CustomEvent<CambioVisibilidad>).detail);
  };
  window.addEventListener(EVENTO_CAMBIO, handler);
  return () => window.removeEventListener(EVENTO_CAMBIO, handler);
}

function emitirCambio(cambio: CambioVisibilidad): void {
  window.dispatchEvent(new CustomEvent<CambioVisibilidad>(EVENTO_CAMBIO, { detail: cambio }));
}

/** Suscripcion combinada a modo/catalogo: re-render de superficies. */
export function suscribirVisibilidad(listener: () => void): () => void {
  /* Suscripcion sin llamada inicial: cada superficie pinta su estado al montar. */
  let primeraModo = true;
  let primeraVis = true;
  const u1 = modoVisibilidadStore.subscribeSimple(() => {
    if (primeraModo) { primeraModo = false; return; }
    listener();
  });
  const u2 = visibilidadStore.subscribeSimple(() => {
    if (primeraVis) { primeraVis = false; return; }
    listener();
  });
  return () => {
    u1();
    u2();
  };
}

/* === Cambio de modo === */

export async function alternarModoVisibilidad(): Promise<void> {
  if (!esAdminActual()) return;
  const siguiente = !modoVisibilidadStore.get();
  if (siguiente) {
    /* No mezclar la vista de visitante con la edicion de visibilidad. */
    try {
      const { previewPublicStore } = await import('../runtime/workspace/stores');
      if (previewPublicStore.get()) previewPublicStore.set(false);
    } catch {
      /* sin workspace cargado */
    }
  }
  modoVisibilidadStore.set(siguiente);
  if (!siguiente) return;
  try {
    await cargarCatalogoAdmin();
  } catch {
    showToast('No se pudo cargar el catálogo de visibilidad');
  }
}

/* === Adaptadores de escritura por tipo === */

function actualizarCatalogoLocal(kind: string, key: string, esPublico: boolean): void {
  visibilidadStore.update((s) => {
    if (!s.catalogo) return s;
    const items = s.catalogo.items.map((item) => {
      if (item.kind !== kind || item.key !== key) return item;
      return {
        ...item,
        es_publico: esPublico,
        estado: (esPublico ? 'publico' : 'privado') as EstadoVisibilidad,
        actions: [esPublico ? 'hacer-privado' : 'hacer-publico'],
      };
    });
    const totales = { total: items.length, publicos: 0, privados: 0, solo_admin: 0 };
    for (const item of items) {
      if (item.estado === 'publico') totales.publicos += 1;
      else if (item.estado === 'privado') totales.privados += 1;
      else totales.solo_admin += 1;
    }
    return { ...s, catalogo: { items, totales } };
  });
}

function actualizarOcultasLocal(kind: string, key: string, esPublico: boolean): void {
  visibilidadStore.update((s) => {
    const ocultas = s.ocultas;
    const cambiarLista = (lista: readonly string[]): string[] => {
      if (esPublico) return lista.filter((k) => k !== key);
      return lista.includes(key) ? [...lista] : [...lista, key];
    };
    if (kind === 'app') return { ...s, ocultas: { ...ocultas, apps: cambiarLista(ocultas.apps) } };
    if (kind === 'aside') return { ...s, ocultas: { ...ocultas, aside: cambiarLista(ocultas.aside) } };
    if (kind === 'page') return { ...s, ocultas: { ...ocultas, pages: cambiarLista(ocultas.pages) } };
    if (kind === 'plugin') return { ...s, ocultas: { ...ocultas, plugins: cambiarLista(ocultas.plugins) } };
    return s;
  });
}

/* Import perezoso en cada adaptador: evita el ciclo services -> workspace -> visibility. */
async function cambiarArticulo(id: string, esPublico: boolean): Promise<void> {
  const { ArticleService } = await import('../../services');
  const article = await ArticleService.update(id, { status: esPublico ? 'published' : 'draft' });
  publishArticleEditorSaved({ articleId: article.id, operation: 'updated' });
}

async function cambiarProyecto(id: string, esPublico: boolean): Promise<void> {
  const { ProjectService } = await import('../../services');
  const project = await ProjectService.update(id, { is_visible: esPublico });
  publishProjectEditorSaved({ projectId: project.id, operation: 'updated' });
}

async function cambiarProducto(id: string, esPublico: boolean): Promise<void> {
  const { ProductService } = await import('../../services');
  const product = await ProductService.update(id, { is_active: esPublico });
  publishProductEditorSaved({ productId: product.id, operation: 'updated' });
}

async function aplicarCambioRemoto(item: ItemVisibilidad, esPublico: boolean): Promise<boolean> {
  switch (item.kind) {
    case 'app':
    case 'aside':
    case 'page':
      await patchSiteVisibilidad(item.kind, item.key, esPublico);
      return true;
    case 'plugin':
      await patchPluginStatus(item.key, esPublico ? 'available' : 'hidden');
      return true;
    case 'media':
      await patchMediaVisibility(item.key, esPublico);
      return true;
    case 'article':
      await cambiarArticulo(item.key, esPublico);
      return true;
    case 'project':
      await cambiarProyecto(item.key, esPublico);
      return true;
    case 'product':
      await cambiarProducto(item.key, esPublico);
      return true;
    default:
      return false;
  }
}

/** Alterna la visibilidad de un item del catalogo (o de una superficie). */
export async function alternarVisibilidad(item: ItemVisibilidad, esPublico: boolean): Promise<boolean> {
  if (!esAdminActual()) return false;
  if (item.estado === 'solo_admin') return false;
  try {
    if (!(await aplicarCambioRemoto(item, esPublico))) return false;
    actualizarOcultasLocal(item.kind, item.key, esPublico);
    actualizarCatalogoLocal(item.kind, item.key, esPublico);
    emitirCambio({ kind: item.kind, key: item.key, esPublico, title: item.title });
    showToast(item.title + ' ahora es ' + (esPublico ? 'público' : 'privado'));
    return true;
  } catch {
    showToast('No se pudo cambiar la visibilidad de ' + item.title);
    return false;
  }
}

/** Inicializa dataset del body, suscripciones y carga de claves publicas. */
export function inicializarVisibilidad(): void {
  if (typeof document !== 'undefined') {
    documentoAplicarModo(modoVisibilidadStore.get());
  }
  authStore.subscribeSimple((auth) => {
    if (auth.capability !== 'admin' && modoVisibilidadStore.get()) {
      modoVisibilidadStore.set(false);
    }
  });
  void cargarOcultas();
}

function documentoAplicarModo(activo: boolean): void {
  if (typeof document === 'undefined' || !document.body) return;
  if (activo) document.body.dataset.modoVisibilidad = 'on';
  else delete document.body.dataset.modoVisibilidad;
}

export type { OcultasPublicas, CatalogoVisibilidad, ItemVisibilidad };
