/* wandori.os — Workspace Stores
 * Stores reactivos del workspace separados para romper el ciclo de importación
 * entre workspace-store.ts y overlay-mutations.ts.
 * [Auditoría v2 — fix ciclo de imports]
 * [VIS-2026-12-28] Modo visibilidad: oculta apps privadas fuera del modo e
 * inyecta privados efimeros (solo presentacion) con el modo activo. */

import { createStore, authStore } from '../../../store';
import { DEFAULT_RELEASE, ADMIN_NODES, VST_NODES, TASK_NODES, TERMINAL_NODES, EDITOR_NODES, NAVEGADOR_NODES } from './default-release';
import { mergeWorkspace } from './merge';
import type { Capability } from '../apps/capability';
import type {
  NodeId, WorkspaceNode, WorkspaceTree,
  WorkspaceOverlay,
  ResolvedWorkspace,
} from './types';
import {
  esAdminActual,
  estaAppOculta,
  modoVisibilidadStore,
  visibilidadStore,
} from '../../visibility/store';
import { esAppSoloAdmin, type CatalogoVisibilidad } from '../../visibility/registro';

const OVERLAY_KEY = 'wandorius:workspace-overlay';
const OVERLAY_VERSION = 1;

/** Modo vista pública: cuando activo, el workspace muestra solo el release
 *  (lo que ven los visitantes), ignorando el overlay del admin. */
export const previewPublicStore = createStore<boolean>(false);

export const EMPTY_OVERLAY: WorkspaceOverlay = {
  version: OVERLAY_VERSION,
  addedItems: {},
  fieldOverrides: {},
  tombstones: [],
};

function loadOverlay(): WorkspaceOverlay {
  try {
    const raw = localStorage.getItem(OVERLAY_KEY);
    if (!raw) return EMPTY_OVERLAY;
    const parsed = JSON.parse(raw) as WorkspaceOverlay;
    if (parsed.version !== OVERLAY_VERSION) return EMPTY_OVERLAY;
    return parsed;
  } catch {
    return EMPTY_OVERLAY;
  }
}

function saveOverlay(overlay: WorkspaceOverlay): void {
  try {
    localStorage.setItem(OVERLAY_KEY, JSON.stringify(overlay));
  } catch {
    /* localStorage full or unavailable */
  }
}

/* === Stores === */

export const releaseStore = createStore<WorkspaceTree>(DEFAULT_RELEASE);
export const overlayStore = createStore<WorkspaceOverlay>(loadOverlay());
export const workspaceStore = createStore<ResolvedWorkspace>(
  mergeWorkspace(DEFAULT_RELEASE, loadOverlay(), 'public'),
);

overlayStore.subscribe((overlay) => {
  saveOverlay(overlay);
});

/* === Visibilidad por nodo (solo presentacion) === */

export function anotarNodo(
  node: WorkspaceNode,
  modo: boolean,
): WorkspaceNode | null {
  if (node.type === 'app' && node.refId) {
    const refId = node.refId;
    const requiere = node.requires ?? 'public';
    /* El contrato manda sobre el requires del nodo (en localhost hay apps
     * solo-admin con requires public, igual que en el aside). */
    if (requiere !== 'public' || esAppSoloAdmin(refId)) {
      return modo ? { ...node, visibilidad: 'solo_admin', visKind: 'app', visKey: refId } : node;
    }
    if (estaAppOculta(refId)) {
      /* Fuera del modo la administradora ve lo mismo que el publico. */
      if (!modo) return null;
      return { ...node, visibilidad: 'privado', visKind: 'app', visKey: refId };
    }
    return modo ? { ...node, visibilidad: 'publico', visKind: 'app', visKey: refId } : node;
  }
  if (modo && node.type === 'resource') {
    const visKind = node.resourceKind === 'article'
      ? 'article'
      : node.resourceKind === 'project'
        ? 'project'
        : node.resourceKind === 'product'
          ? 'product'
          : ['image', 'audio', 'video'].includes(node.resourceKind ?? '')
            ? 'media'
            : undefined;
    if (visKind) {
      return { ...node, visibilidad: 'publico', visKind, visKey: node.refId ?? node.id };
    }
  }
  return node;
}

/** Recursos privados efimeros para el modo: nunca entran en overlay ni release. */
function inyectarRecursosPrivados(
  nodeMap: Record<NodeId, WorkspaceNode>,
  catalogo: CatalogoVisibilidad | null,
): void {
  if (!catalogo) return;
  for (const item of catalogo.items) {
    if (item.estado !== 'privado') continue;
    let resourceKind: WorkspaceNode['resourceKind'];
    let publicLocator: WorkspaceNode['publicLocator'];
    if (item.kind === 'article') {
      const slug = item.href?.split('/article/')[1];
      if (!slug) continue;
      resourceKind = 'article';
      publicLocator = { appId: 'reader', params: { slug } };
    } else if (item.kind === 'project') {
      resourceKind = 'project';
      publicLocator = { appId: 'projects', params: {} };
    } else if (item.kind === 'product') {
      resourceKind = 'product';
      publicLocator = { appId: 'store', params: {} };
    } else if (item.kind === 'media') {
      resourceKind = 'image';
      publicLocator = { appId: 'finder', params: {} };
    } else {
      continue;
    }
    const id = 'vis-' + item.kind + '-' + item.key;
    if (nodeMap[id]) continue;
    nodeMap[id] = {
      id,
      parentId: 'desktop',
      type: 'resource',
      label: item.title,
      refId: item.key,
      resourceKind,
      publicLocator,
      requires: 'public',
      visibilidad: 'privado',
      visKind: item.kind,
      visKey: item.key,
      mobileOrder: 90,
    };
  }
}

/* === Recompute con debounce via microtask ===
 * Evita triple recompute al iniciar (releaseStore + overlayStore + authStore). */

let recomputeScheduled = false;
function scheduleRecompute(): void {
  if (recomputeScheduled) return;
  recomputeScheduled = true;
  queueMicrotask(() => {
    recomputeScheduled = false;
    const release = releaseStore.get();
    const overlay = previewPublicStore.get() ? EMPTY_OVERLAY : overlayStore.get();
    const auth = authStore.get();
    const capability: Capability = auth.capability;
    const modo = capability === 'admin' && modoVisibilidadStore.get() && esAdminActual();
    const catalogo = visibilidadStore.get().catalogo;

    /* [Auditoría v4 §5.4] Inyectar nodos admin dinámicamente. La carpeta VST
     * (con Réplica dentro) es estructural y pública: entra siempre, haya la
     * release que haya publicada en el backend. */
    const base: Record<NodeId, WorkspaceNode> = { ...release.nodes, ...VST_NODES, ...TASK_NODES, ...TERMINAL_NODES, ...EDITOR_NODES, ...NAVEGADOR_NODES };
    if (capability === 'admin') {
      for (const [id, node] of Object.entries(ADMIN_NODES)) {
        base[id] = { ...node, requires: 'admin' as const };
      }
    }
    const nodeMap: Record<NodeId, WorkspaceNode> = {};
    for (const [id, node] of Object.entries(base)) {
      const anotado = anotarNodo(node, modo);
      if (anotado) nodeMap[id] = anotado;
    }
    if (modo) inyectarRecursosPrivados(nodeMap, catalogo);
    const augmentedRelease: WorkspaceTree = { version: release.version, nodes: nodeMap };
    workspaceStore.set(mergeWorkspace(augmentedRelease, overlay, capability));
  });
}

releaseStore.subscribe(() => scheduleRecompute());
overlayStore.subscribe(() => scheduleRecompute());
authStore.subscribe(() => scheduleRecompute());
previewPublicStore.subscribe(() => scheduleRecompute());
modoVisibilidadStore.subscribe(() => scheduleRecompute());
visibilidadStore.subscribe(() => scheduleRecompute());
