/* wandori.os - Registro de visibilidad (espejo de src/services/visibility_svc.rs)
 * VIS-2026-12-28: claves estaticas de apps/aside/paginas y contrato del
 * catalogo admin. Las apps con requires distinto de public quedan como
 * solo_admin fijas (nunca se ofrecen al publico). */

export type EstadoVisibilidad = 'publico' | 'privado' | 'solo_admin';
export type ScopeSitio = 'app' | 'aside' | 'page';
export type KindVisibilidad =
  | 'article' | 'project' | 'product' | 'media' | 'plugin'
  | 'app' | 'aside' | 'page';

export interface OcultasPublicas {
  readonly apps: readonly string[];
  readonly aside: readonly string[];
  readonly pages: readonly string[];
  readonly plugins: readonly string[];
}

export const OCULTAS_VACIAS: OcultasPublicas = { apps: [], aside: [], pages: [], plugins: [] };

export interface ItemVisibilidad {
  readonly kind: KindVisibilidad | string;
  readonly key: string;
  readonly title: string;
  es_publico: boolean;
  estado: EstadoVisibilidad;
  readonly source: string;
  actions: string[];
  readonly href: string | null;
}

export interface TotalesVisibilidad {
  total: number;
  publicos: number;
  privados: number;
  solo_admin: number;
}

export interface CatalogoVisibilidad {
  items: ItemVisibilidad[];
  totales: TotalesVisibilidad;
}

export const APPS_TOGGLEABLES: readonly string[] = [
  'replica', 'gramo', 'separador', 'pulso', 'task', 'navegador',
];

export const APPS_SOLO_ADMIN: readonly string[] = [
  'terminal-linux', 'icon-editor', 'settings', 'admin', 'media-library', 'analytics',
];

export const VST_SLUGS: readonly string[] = ['replica', 'gramo', 'separador', 'pulso'];

export const ASIDE_KEYS = {
  vstTodos: 'vst-todos',
  tienda: 'tienda',
  about: 'about',
  correo: 'correo',
  grupoMusic: 'grupo-music',
  grupoProgramming: 'grupo-programming',
  grupoArt: 'grupo-art',
  grupoBlog: 'grupo-blog',
} as const;

export const PAGINAS_KEYS: readonly string[] = [
  '/', '/vst', '/store', '/projects', '/gallery', '/about',
];

export function esAppToggleable(id: string): boolean {
  return APPS_TOGGLEABLES.includes(id);
}

export function esAppSoloAdmin(id: string): boolean {
  return APPS_SOLO_ADMIN.includes(id);
}

export function accionParaEstado(esPublico: boolean): 'hacer-publico' | 'hacer-privado' {
  return esPublico ? 'hacer-privado' : 'hacer-publico';
}
