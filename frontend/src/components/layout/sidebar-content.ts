/* wandori.os — Contenido real del aside
 * Carga los servicios públicos y los mapea a elementos del aside.
 * VIS-2026-12-28: en modo visibilidad (admin) carga tambien las listas admin
 * para mostrar los items privados atenuados con insignia y menu contextual. */

import { ArticleService, MediaService, ProductService, ProjectService } from '../../services';
import type { EstadoVisibilidad } from '../../features/visibility/registro';

export type KindContenidoAside = 'product' | 'project' | 'media' | 'article';

export interface ElementoAside {
  readonly id: string;
  readonly titulo: string;
  /** Ruta interna; '' = archivo de música (acción del reproductor, fuera del aside). */
  readonly destino: string;
  /** Kind del catalogo de visibilidad y clave interna (uuid) para alternarla. */
  readonly kind?: KindContenidoAside;
  readonly refKey?: string;
  readonly estado?: EstadoVisibilidad;
}

export interface ContenidoAside {
  readonly vsts: readonly ElementoAside[];
  readonly proyectos: readonly ElementoAside[];
  readonly arte: readonly ElementoAside[];
  readonly articulos: readonly ElementoAside[];
}

export const CONTENIDO_VACIO: ContenidoAside = { vsts: [], proyectos: [], arte: [], articulos: [] };

function tituloArchivo(nombre: string, alt: string): string {
  const base = alt.trim() || nombre;
  return base.replace(/\.[a-z0-9]+$/i, '');
}

function idDePreview(url: string, respaldo: string): string {
  const m = /\/api\/media\/([^/]+)\/preview/.exec(url);
  return m ? decodeURIComponent(m[1]) : respaldo;
}

async function cargarVsts(modo: boolean): Promise<readonly ElementoAside[]> {
  if (modo) {
    const productos = await ProductService.listAll();
    return productos.map((p) => ({
      id: p.id,
      titulo: p.name,
      destino: '/store',
      kind: 'product' as const,
      refKey: p.id,
      estado: p.is_active ? 'publico' : 'privado',
    }));
  }
  const productos = await ProductService.listPublic();
  return productos.map((p) => ({
    id: p.id, titulo: p.name, destino: '/store', kind: 'product' as const, refKey: p.id, estado: 'publico',
  }));
}

async function cargarProyectos(modo: boolean): Promise<readonly ElementoAside[]> {
  if (modo) {
    const proyectos = await ProjectService.listAll();
    return proyectos.map((p) => ({
      id: p.id,
      titulo: p.title,
      destino: '/projects',
      kind: 'project' as const,
      refKey: p.id,
      estado: p.is_visible ? 'publico' : 'privado',
    }));
  }
  const proyectos = await ProjectService.list();
  return proyectos.map((p) => ({
    id: p.id, titulo: p.title, destino: '/projects', kind: 'project' as const, refKey: p.id, estado: 'publico',
  }));
}

/** file_type puede venir como categoria ('image') o MIME ('image/jpeg'). */
function tipoMedia(tipo: string, base: 'image' | 'audio'): boolean {
  return tipo === base || tipo.startsWith(base + '/');
}

async function cargarArte(modo: boolean): Promise<readonly ElementoAside[]> {
  const elementos: ElementoAside[] = [];
  if (modo) {
    const media = await MediaService.listAdmin();
    for (const item of media) {
      const esAudio = tipoMedia(item.file_type, 'audio');
      const esImagen = tipoMedia(item.file_type, 'image');
      if (!esAudio && !esImagen) continue;
      const visibilidad = (item as { visibility?: string }).visibility;
      elementos.push({
        id: item.id,
        titulo: tituloArchivo(item.file_name, item.alt_text),
        destino: esImagen ? '/gallery' : '',
        kind: 'media' as const,
        refKey: item.id,
        estado: visibilidad === 'public' ? 'publico' : 'privado',
      });
    }
    return elementos;
  }
  const media = await MediaService.list();
  for (const item of media) {
    const esAudio = tipoMedia(item.file_type, 'audio');
    const esImagen = tipoMedia(item.file_type, 'image');
    if (!esAudio && !esImagen) continue;
    elementos.push({
      id: item.file_name,
      titulo: tituloArchivo(item.file_name, item.alt_text),
      destino: esImagen ? '/gallery' : '',
      kind: 'media' as const,
      refKey: idDePreview(item.url, item.file_name),
      estado: 'publico',
    });
  }
  return elementos;
}

async function cargarArticulos(modo: boolean): Promise<readonly ElementoAside[]> {
  if (modo) {
    const pagina = await ArticleService.listByStatus('all', 1, 100);
    return pagina.items.map((a) => ({
      id: a.id,
      titulo: a.title,
      destino: '/article/' + a.slug,
      kind: 'article' as const,
      refKey: a.id,
      estado: a.status === 'published' ? 'publico' : 'privado',
    }));
  }
  const pagina = await ArticleService.list(1, 50);
  return pagina.items.map((a) => ({
    id: a.id, titulo: a.title, destino: '/article/' + a.slug, kind: 'article' as const, refKey: a.id, estado: 'publico',
  }));
}

export async function cargarContenidoAside(modoVisibilidad = false): Promise<ContenidoAside> {
  const [vsts, proyectos, arte, articulos] = await Promise.allSettled([
    cargarVsts(modoVisibilidad), cargarProyectos(modoVisibilidad), cargarArte(modoVisibilidad), cargarArticulos(modoVisibilidad),
  ]);
  const valor = (r: PromiseSettledResult<readonly ElementoAside[]>): readonly ElementoAside[] =>
    r.status === 'fulfilled' ? r.value : [];
  return { vsts: valor(vsts), proyectos: valor(proyectos), arte: valor(arte), articulos: valor(articulos) };
}
