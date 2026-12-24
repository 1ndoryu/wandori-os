/* wandori.os — Contenido real del aside
 * Carga los servicios públicos y los mapea a elementos del aside:
 * productos (VST) y proyectos son programas; la media audio/imagen son
 * archivos; los artículos son los textos de Blog. Cada fuente que falla
 * queda vacía sin romper el aside: el contenido se añade poco a poco
 * desde administración/tienda/media y aparecerá solo. */

import { ArticleService, MediaService, ProductService, ProjectService } from '../../services';

export interface ElementoAside {
  readonly id: string;
  readonly titulo: string;
  /** Ruta interna; '' = archivo de música (acción del reproductor, fuera del aside). */
  readonly destino: string;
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

async function cargarVsts(): Promise<readonly ElementoAside[]> {
  const productos = await ProductService.listPublic();
  return productos.map((p) => ({ id: p.id, titulo: p.name, destino: '/store' }));
}

async function cargarProyectos(): Promise<readonly ElementoAside[]> {
  const proyectos = await ProjectService.list();
  return proyectos.map((p) => ({ id: p.id, titulo: p.title, destino: '/projects' }));
}

async function cargarArte(): Promise<readonly ElementoAside[]> {
  const media = await MediaService.list();
  const elementos: ElementoAside[] = [];
  for (const item of media) {
    const esAudio = item.file_type.startsWith('audio/');
    const esImagen = item.file_type.startsWith('image/');
    if (!esAudio && !esImagen) continue;
    elementos.push({
      id: item.file_name,
      titulo: tituloArchivo(item.file_name, item.alt_text),
      destino: esImagen ? '/gallery' : '',
    });
  }
  return elementos;
}

async function cargarArticulos(): Promise<readonly ElementoAside[]> {
  const pagina = await ArticleService.list(1, 50);
  return pagina.items.map((a) => ({ id: a.id, titulo: a.title, destino: '/article/' + a.slug }));
}

export async function cargarContenidoAside(): Promise<ContenidoAside> {
  const [vsts, proyectos, arte, articulos] = await Promise.allSettled([
    cargarVsts(), cargarProyectos(), cargarArte(), cargarArticulos(),
  ]);
  const valor = (r: PromiseSettledResult<readonly ElementoAside[]>): readonly ElementoAside[] =>
    r.status === 'fulfilled' ? r.value : [];
  return { vsts: valor(vsts), proyectos: valor(proyectos), arte: valor(arte), articulos: valor(articulos) };
}
