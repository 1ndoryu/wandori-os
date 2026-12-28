/* wandori.os — Default Release
 * Release estático que representa el estado inicial del escritorio.
 * Por decisión del 2026-12-23 el escritorio empieza de cero: sin nodos
 * públicos. Cada icono se añadirá aquí al definir el estado inicial
 * (y después se publicará como release activo del backend).
 * Solo incluye nodos públicos. Los nodos admin se añaden dinámicamente
 * en stores.ts cuando el usuario está autenticado.
 * [Auditoría v4 §5.4] Nodos admin separados del bundle público. */

import type { WorkspaceNode, WorkspaceTree } from './types';

/** Release v1 — estado inicial vacío (escritorio de cero). */
export const DEFAULT_RELEASE: WorkspaceTree = {
  version: 1,
  nodes: {},
};

/** Carpeta VST del escritorio con Réplica dentro: es estructura del catálogo de
 *  programas embebidos, no contenido editorial, por eso se inyecta siempre en
 *  stores.ts (como los nodos admin) y no depende de la release activa del backend:
 *  publicar una release nueva no la borra ni la duplica (mismos ids). */
export const VST_NODES: Record<string, WorkspaceNode> = {
  /* La clave del registro ES el id en el merge: sin esto el Finder titulaba la carpeta por su id. */
  'carpeta-vst': {
    id: 'carpeta-vst', parentId: 'desktop', type: 'folder', label: 'VST',
    position: { col: 0, row: 0 }, mobilePosition: { col: 0, row: 0 }, mobileOrder: 0, requires: 'public',
  },
  'vst-replica': {
    id: 'vst-replica', parentId: 'carpeta-vst', type: 'app', label: 'Réplica', refId: 'replica',
    position: { col: 0, row: 0 }, mobilePosition: { col: 0, row: 0 }, mobileOrder: 0, requires: 'public',
  },
  'vst-gramo': {
    id: 'vst-gramo', parentId: 'carpeta-vst', type: 'app', label: 'Gramo', refId: 'gramo',
    position: { col: 0, row: 1 }, mobilePosition: { col: 0, row: 1 }, mobileOrder: 1, requires: 'public',
  },
  'vst-separador': {
    id: 'vst-separador', parentId: 'carpeta-vst', type: 'app', label: 'Separador', refId: 'separador',
    position: { col: 0, row: 2 }, mobilePosition: { col: 0, row: 2 }, mobileOrder: 2, requires: 'public',
  },
  'vst-pulso': {
    id: 'vst-pulso', parentId: 'carpeta-vst', type: 'app', label: 'Pulso', refId: 'pulso',
    position: { col: 0, row: 3 }, mobilePosition: { col: 0, row: 3 }, mobileOrder: 3, requires: 'public',
  },
};

/** Icono de task en el escritorio: programa externo embebido (no vive en la
 * carpeta VST). Se inyecta siempre como VST_NODES porque es catálogo de
 * programas, no contenido editorial dependiente de la release activa. */
export const TASK_NODES: Record<string, WorkspaceNode> = {
  'prog-task': {
    id: 'prog-task', parentId: 'desktop', type: 'app', label: 'Task', refId: 'task',
    position: { col: 1, row: 0 }, mobilePosition: { col: 1, row: 0 }, mobileOrder: 3, requires: 'public',
  },
};

/** Icono de la Terminal Linux en el escritorio: hasta ahora la app solo
 * existía en el aside y en la ruta /terminal, sin nodo en el escritorio.
 * Se inyecta siempre como TASK_NODES (catálogo de programas, no contenido
 * editorial) y su `requires` replica la puerta del registro de la app: en
 * localhost es pública (invitada) y en producción exige admin; así el
 * icono nunca se muestra a quien no puede abrirla. */
export const TERMINAL_NODES: Record<string, WorkspaceNode> = {
  'prog-terminal': {
    id: 'prog-terminal', parentId: 'desktop', type: 'app', label: 'Terminal', refId: 'terminal-linux',
    position: { col: 2, row: 0 }, mobilePosition: { col: 2, row: 0 }, mobileOrder: 6,
    /* typeof: en tests Node (sin DOM) el modulo se importa sin location. */
    requires: typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? 'public' : 'admin',
  },
};

/** Icono del Editor de iconos en el escritorio (programa del OS, plan
 * ICONEDIT-2026-12-25): misma puerta que la Terminal — publica en
 * localhost, admin en produccion — tras carpeta VST, task y Terminal. */
export const EDITOR_NODES: Record<string, WorkspaceNode> = {
  'prog-icon-editor': {
    id: 'prog-icon-editor', parentId: 'desktop', type: 'app', label: 'Iconos', refId: 'icon-editor',
    position: { col: 3, row: 0 }, mobilePosition: { col: 3, row: 0 }, mobileOrder: 9,
    requires: typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? 'public' : 'admin',
  },
};

/** Icono del Navegador en el escritorio: programa del OS (página «Todos los VST»),
 * tras Iconos en la fila superior. Su icono es un planeta con anillo. */
export const NAVEGADOR_NODES: Record<string, WorkspaceNode> = {
  'prog-navegador': {
    id: 'prog-navegador', parentId: 'desktop', type: 'app', label: 'Navegador', refId: 'navegador',
    position: { col: 4, row: 0 }, mobilePosition: { col: 4, row: 0 }, mobileOrder: 10, requires: 'public',
  },
};

/** Nodos exclusivos de admin — NO incluidos en DEFAULT_RELEASE.
 *  Se añaden dinámicamente en stores.ts cuando capability = 'admin'. */
export const ADMIN_NODES: Record<string, WorkspaceNode> = {
  settings: {
    id: 'settings', parentId: 'desktop', type: 'app', label: 'Configuración', refId: 'settings',
    position: { col: 0, row: 4 }, mobilePosition: { col: 2, row: 1 }, mobileOrder: 4, requires: 'admin',
  },
  admin: {
    id: 'admin', parentId: 'desktop', type: 'app', label: 'Admin', refId: 'admin',
    position: { col: 0, row: 5 }, mobilePosition: { col: 0, row: 2 }, mobileOrder: 5, requires: 'admin',
  },
  mediaLibrary: {
    id: 'mediaLibrary', parentId: 'desktop', type: 'app', label: 'Biblioteca de media', refId: 'media-library',
    position: { col: 1, row: 1 }, mobilePosition: { col: 2, row: 2 }, mobileOrder: 7, requires: 'admin',
  },
  analytics: {
    id: 'analytics', parentId: 'desktop', type: 'app', label: 'Estadísticas', refId: 'analytics',
    position: { col: 1, row: 2 }, mobilePosition: { col: 0, row: 3 }, mobileOrder: 8, requires: 'admin',
  },
};
