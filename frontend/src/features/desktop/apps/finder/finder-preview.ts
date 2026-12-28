/* wandori.os — Finder (File Browser)
 * Explorador de archivos del OS.
 * Lee hijos de un nodo del workspace y los renderiza usando ResourceTypeRegistry.
 * Soporta: navegación entre carpetas, abrir recursos, context menu, drag.
 * [Plan 297A-11] Reemplaza el preview hardcodeado de 297A-2.
 * [Auditoría v2] Navega dentro de la misma ventana en vez de abrir una nueva por carpeta.
 */

import {
  ArrowLeft,
  File,
  Package,
  type IconNode,
} from 'lucide';
import { crearIcono as createElement } from '../../../../components/ui/icons/crear-icono';
import { createEl } from '../../../../utils/dom';
import { workspaceStore, getChildren, moveNodeToParent } from '../../../runtime/workspace/workspace-store';
import { openContextMenu } from '../../components/desktop-context-menu';
import {
  selectionStore,
  selectSingle,
  selectMany,
  selectBackground,
  isSelected,
  clearSelection,
  toggleSelect,
  extendSelect,
  getSelectedIds,
} from '../../../runtime/selection-store';
import { enableDrag, makeDropTarget } from '../../utils/icon-drag';
import { enableSelectionBand } from '../../utils/selection-band';
import { authStore } from '../../../../store';
import type { ResolvedNode } from '../../../runtime/workspace/types';
import { resolvePublicResourceTarget, canOpenNodeFromShell } from '../../../runtime/workspace/public-resource-locator';
import { AppRegistry } from '../../../runtime/apps/app-registry';
import { resolveResourceIcon, resolveResourceIconType } from '../../../runtime/resource-type-registry';
import { showToast } from '../../../../components/ui/toast';
import { createModal } from '../../../../components/ui/dialogos/modal';
import { trackImageDownload } from '../../../analytics/tracker';

export interface FinderOptions {
  folderId: string;
  onOpenApp: (appId: string, params?: Record<string, string>) => void;
  onNavigate?: (folderId: string, label: string) => void;
}

interface FinderContext {
  finder: HTMLElement;
  pathEl: HTMLElement;
  grid: HTMLElement;
  itemElements: Map<string, HTMLElement>;
  backStack: string[];
  currentFolderId: string;
  options: FinderOptions;
}

/* [018A-79] Los iconos ya no viven en un mapa local: los recursos resuelven en
 * ResourceTypeRegistry (fuente única con escritorio y móvil) y las apps en
 * AppRegistry. Antes este mapa local divergía del escritorio (artículo → carpeta). */
function getNodeIcon(node: ResolvedNode): IconNode {
  if (node.type === 'folder') return resolveResourceIcon('folder');
  if (node.type === 'resource' && node.resourceKind) {
    return resolveResourceIcon(node.resourceKind);
  }
  if (node.type === 'app' && node.refId) {
    return AppRegistry.get(node.refId)?.icon ?? Package;
  }
  return File;
}

function getNodeIconType(node: ResolvedNode): 'folder' | 'document' | 'application' {
  if (node.type === 'folder') return 'folder';
  if (node.type === 'resource' && node.resourceKind) {
    return resolveResourceIconType(node.resourceKind);
  }
  if (node.type === 'app') return 'application';
  return 'document';
}

function buildBreadcrumb(
  folderId: string,
  nodes: Readonly<Record<string, ResolvedNode>>,
): { id: string; label: string }[] {
  const crumbs: { id: string; label: string }[] = [];
  let current: string | null = folderId;
  while (current && current !== 'desktop') {
    const n: ResolvedNode | undefined = nodes[current];
    if (!n) break;
    crumbs.unshift({ id: n.id, label: n.label });
    current = n.parentId;
  }
  crumbs.unshift({ id: 'desktop', label: 'Escritorio' });
  return crumbs;
}

function getFinderGroupIds(): readonly string[] {
  const st = selectionStore.get();
  return st.source === 'finder' && st.selectedIds.length > 1 ? st.selectedIds : [];
}

function moveFinderGroupToTarget(_draggedId: string, targetId: string, groupIds: readonly string[]): void {
  for (const id of groupIds) {
    if (id !== targetId) moveNodeToParent(id, targetId);
  }
}

function navigateTo(ctx: FinderContext, folderId: string, push = true): void {
  if (push && folderId !== ctx.currentFolderId) ctx.backStack.push(ctx.currentFolderId);
  ctx.currentFolderId = folderId;
  /* [018A-88] Al cambiar de carpeta la selección anterior deja de existir:
   * se limpia para que no queden ids huérfanos en el store global. */
  clearSelection();
  renderFinder(ctx);
  makeDropTarget({ el: ctx.grid, dropId: ctx.currentFolderId, context: 'finder' });
  const ws = workspaceStore.get();
  const node = ws.nodes[folderId];
  /* [018A-87] Ya no hay carpeta "Galería" en el workspace: el fallback es genérico. */
  const label = node?.label ?? (folderId === 'desktop' ? 'Escritorio' : folderId);
  ctx.options.onNavigate?.(folderId, label);
}

function buildFinderTargets(node: ResolvedNode): {
  targets: Array<{ id: string; kind: 'folder' | 'shortcut' | 'app' }>;
  allFolders: boolean;
} {
  /* [058A-4] Clic derecho sobre un ítem de la multi-selección: el menú actúa
   * sobre TODOS los seleccionados; sobre un ítem no seleccionado, se
   * selecciona solo ese. El contexto es 'folder' solo si todos los targets
   * son carpetas; una selección mixta usa 'icon' (incluye copiar/cortar/
   * eliminar multi). */
  const alreadySelected = isSelected(node.id, 'finder');
  const ids = alreadySelected ? getSelectedIds() : [node.id];
  if (!alreadySelected) selectSingle(node.id, 'finder');
  const ws = workspaceStore.get();
  const targets = ids
    .map(id => ws.nodes[id])
    .filter((n): n is ResolvedNode => Boolean(n))
    .map((n): { id: string; kind: 'folder' | 'shortcut' | 'app' } => {
      if (n.type === 'folder') return { id: n.refId ?? n.id, kind: 'folder' };
      if (n.type === 'resource') return { id: n.refId ?? n.id, kind: 'shortcut' };
      return { id: n.refId ?? n.id, kind: 'app' };
    });
  return { targets, allFolders: targets.every(t => t.kind === 'folder') };
}

function openFinderItemContextMenu(event: MouseEvent, node: ResolvedNode): void {
  event.preventDefault();
  event.stopPropagation();
  const { targets, allFolders } = buildFinderTargets(node);
  openContextMenu({
    context: allFolders ? 'folder' : 'icon',
    targets,
    capability: authStore.get().capability,
    x: event.clientX,
    y: event.clientY,
  });
}

function handleFinderItemMouseDown(
  event: MouseEvent,
  nodeId: string,
  getIdsInOrder: () => readonly string[],
): void {
  if (event.button !== 0 || event.detail !== 1) return;
  /* [058A-4] Selección múltiple estilo Windows: Ctrl/Cmd alterna, Shift
   * extiende rango (orden visible) y el clic simple reemplaza. Un clic
   * sobre un ítem YA seleccionado conserva la selección (permite
   * arrastrar el grupo). */
  if (event.ctrlKey || event.metaKey) toggleSelect(nodeId, 'finder');
  else if (event.shiftKey) extendSelect(nodeId, getIdsInOrder(), 'finder');
  else if (!isSelected(nodeId, 'finder')) selectSingle(nodeId, 'finder');
}

function renderFinder(ctx: FinderContext): void {
  const ws = workspaceStore.get();
  ctx.pathEl.innerHTML = '';
  /* [018A-91] Botón 'volver' a la carpeta anterior: deshabilitado cuando no
   * hay historial (carpeta raíz del Finder). Se reconstruye en cada render
   * porque pathEl se vacía; el listener navega con push=false para no
   * re-empujar la carpeta de la que se vuelve. */
  const backBtn = createEl('button', {
    type: 'button',
    className: 'desktop-finder__back',
    ariaLabel: 'Volver a la carpeta anterior',
  });
  /* Flecha «volver»: tamaño 32 para que Mac 1-Bit use la variante v24 fina
   * (el CSS la escala a 19px); con la v16 se veía gruesa. */
  backBtn.appendChild(createEl('span', { className: 'desktop-finder__back-icon' }, createElement(ArrowLeft, 32)));
  backBtn.disabled = ctx.backStack.length === 0;
  backBtn.addEventListener('click', () => {
    const prev = ctx.backStack.pop();
    if (prev) navigateTo(ctx, prev, false);
  });
  ctx.pathEl.appendChild(backBtn);
  const crumbs = buildBreadcrumb(ctx.currentFolderId, ws.nodes as Readonly<Record<string, ResolvedNode>>);
  for (let i = 0; i < crumbs.length; i++) {
    if (i > 0) {
      ctx.pathEl.appendChild(createEl('span', { className: 'desktop-finder__path-sep', textContent: ' / ' }));
    }
    const crumb = createEl('button', {
      type: 'button', className: 'desktop-finder__path-crumb', textContent: crumbs[i].label,
    });
    const crumbId = crumbs[i].id;
    crumb.addEventListener('click', () => { navigateTo(ctx, crumbId); });
    ctx.pathEl.appendChild(crumb);
  }
  const children = getChildren(ctx.currentFolderId)
    /* [058A-3] Solo se listan nodos con apertura posible (carpeta, app,
     * visor de imagen o URL pública). Los recursos con locator roto o sin
     * URL no aparecen: su doble clic solo produciría un aviso. */
    .filter((child) => canOpenNodeFromShell(child, { allowImagePreview: true }));
  ctx.grid.innerHTML = '';
  ctx.itemElements.clear();
  /* [058A-4] idsInOrder del render actual: orden visible del grid para
   * extender el rango con Shift desde el último seleccionado. */
  const visibleIds = children.map(c => c.id);
  for (const child of children) {
    const item = createFinderItem(child, (folderId) => navigateTo(ctx, folderId), ctx.options, () => visibleIds);
    ctx.itemElements.set(child.id, item);
    enableDrag({
      el: item, nodeId: child.id, context: 'finder', gridEl: ctx.grid,
      getGroupIds: getFinderGroupIds,
      onGroupDrop: moveFinderGroupToTarget,
    });
    if (child.type === 'folder') {
      makeDropTarget({ el: item, dropId: child.id, context: 'finder' });
    }
    ctx.grid.appendChild(item);
  }
}

export function createFinderPreview(options: FinderOptions): HTMLElement {
  const finder = createEl('div', { className: 'desktop-finder' });
  const pathEl = createEl('div', { className: 'desktop-finder__path' });
  const grid = createEl('div', { className: 'desktop-finder__grid' });
  const ctx: FinderContext = {
    finder,
    pathEl,
    grid,
    itemElements: new Map<string, HTMLElement>(),
    backStack: [],
    currentFolderId: options.folderId,
    options,
  };
  makeDropTarget({ el: grid, dropId: ctx.currentFolderId, context: 'finder' });
  /* [018A-88] Menú contextual del fondo de carpeta: el grid abre las acciones
   * de creación del contexto 'finder'. Los ítems del grid tienen su propio
   * handler con stopPropagation, así que este solo dispara sobre el fondo. */
  grid.addEventListener('contextmenu', ((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target !== grid) return;
    e.preventDefault();
    selectBackground('finder');
    openContextMenu({
      context: 'finder',
      targets: [{ id: ctx.currentFolderId, kind: 'folder' }],
      capability: authStore.get().capability,
      x: e.clientX,
      y: e.clientY,
    });
  }) as EventListener);
  finder.append(pathEl, grid);
  /* [018A-90] Navegación programática desde comandos globales (workspace:open):
   * el comando no puede invocar navigateTo (closure), así que dispara un
   * evento sobre el content de la ventana del Finder enfocada; el preview lo
   * traduce a navigateTo y onNavigate sincroniza título y params en el
   * windowStore (taskbar + reapertura de la carpeta de origen). */
  finder.addEventListener('finder:navigate', ((e: Event) => {
    const folderId = (e as CustomEvent<{ folderId?: string }>).detail?.folderId;
    if (folderId) navigateTo(ctx, folderId);
  }) as EventListener);
  const render = (): void => renderFinder(ctx);
  renderFinder(ctx);
  workspaceStore.subscribe(() => { render(); });
  /* [058A-4] Actualización selectiva de la selección: se aplica/remueve la
   * clase --selected y aria-selected sobre los ítems existentes SIN re-render
   * completo (antes selectionStore.subscribe llamaba a render() y reconstruía
   * todo el grid en cada clic; con la banda de selección eso sería inviable).
   * El re-render completo sigue ocurriendo solo en cambios del workspace o
   * navegación. */
  selectionStore.subscribe(() => {
    for (const [id, el] of ctx.itemElements) {
      const selected = isSelected(id, 'finder');
      el.classList.toggle('desktop-finder__item--selected', selected);
      el.setAttribute('aria-selected', String(selected));
    }
  });
  /* [058A-4] Banda de selección (rubber band) desde el fondo del grid del
   * Finder. El clic simple en el fondo sin arrastre limpia la selección;
   * con Ctrl/Cmd la banda es aditiva. El feedback provisional usa
   * .desktop-finder__item--banded sin tocar el store hasta soltar. */
  enableSelectionBand({
    container: grid,
    getItems: () => Array.from(grid.children)
      .filter((el): el is HTMLElement => el instanceof HTMLElement && el.classList.contains('desktop-finder__item') && Boolean(el.getAttribute('data-node-id')))
      .map(el => ({ id: el.getAttribute('data-node-id')!, el })),
    itemFeedbackClass: 'desktop-finder__item--banded',
    onApply: (ids, additive) => {
      if (ids.length === 0 && !additive) {
        clearSelection();
        return;
      }
      selectMany(ids, 'finder', { additive });
    },
  });
  return finder;
}

function createFinderItem(
  node: ResolvedNode,
  navigateToFolder: (folderId: string) => void,
  options: FinderOptions,
  getIdsInOrder: () => readonly string[],
): HTMLElement {
  const icon = getNodeIcon(node);
  const isImage = node.type === 'resource' && node.resourceKind === 'image';
  const item: HTMLElement = isImage
    ? createEl('figure', { className: `desktop-finder__item desktop-finder__item--${getNodeIconType(node)}`, ariaLabel: node.label })
    : createEl('button', {
        type: 'button', className: `desktop-finder__item desktop-finder__item--${getNodeIconType(node)}`, ariaLabel: node.label,
      });
  item.setAttribute('data-node-id', node.id);
  /* [018A-88] Estado de selección visible: la clase --selected reutiliza los
   * tokens de selección del OS (--sistema-inverso-*) igual que el escritorio. */
  const selected = isSelected(node.id, 'finder');
  item.classList.toggle('desktop-finder__item--selected', selected);
  item.setAttribute('aria-selected', String(selected));
  if (isImage && node.refId) {
    const img = createEl('img', {
      className: 'desktop-finder__thumbnail', src: `/api/media/${node.refId}/preview`, alt: node.label, loading: 'lazy',
    });
    img.onerror = () => { img.classList.add('oculto'); };
    item.appendChild(img);
  } else {
    /* Icono del Finder a 40px: tamaño 40 para que Mac 1-Bit use la
     * variante v24 fina en vez de la v16 estirada. */
    const iconSvg = createElement(icon, 40);
    iconSvg.classList.add('desktop-finder__icon');
    item.appendChild(iconSvg);
  }
  item.appendChild(createEl('span', { className: 'desktop-finder__label', textContent: node.label }));
  item.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    activateNode(node, navigateToFolder, options);
  });
  item.addEventListener('mousedown', ((e: MouseEvent) => {
    handleFinderItemMouseDown(e, node.id, getIdsInOrder);
  }) as EventListener);
  item.addEventListener('contextmenu', ((e: MouseEvent) => {
    openFinderItemContextMenu(e, node);
  }) as EventListener);
  return item;
}

function activateNode(
  node: ResolvedNode,
  navigateToFolder: (folderId: string) => void,
  options: FinderOptions,
): void {
  if (node.type === 'folder') {
    navigateToFolder(node.id);
  } else if (node.type === 'resource' && node.resourceKind === 'image' && node.refId) {
    /* [018A-87] Las imágenes de Documentos se abren con visor local (preview
     * pública + descargar), sin pasar por un deep link de app. */
    openImagePreview(node.refId, node.label);
  } else if (node.type === 'resource' && node.resourceKind) {
    const publicTarget = resolvePublicResourceTarget(node);
    if (publicTarget) {
      options.onOpenApp(publicTarget.appId, publicTarget.params);
      return;
    }
    showToast('Este recurso todavía no tiene una referencia pública disponible');
  } else if (node.type === 'app' && node.refId) {
    options.onOpenApp(node.refId);
  }
}

/* [018A-87] Visor modal de imagen para los recursos de Documentos.
 * Usa la preview pública (/api/media/{id}/preview) y permite descargar.
 * Reutiliza createModal y trackImageDownload (mismo patrón que la página
 * /gallery) para no duplicar recetas visuales. */
function openImagePreview(mediaId: string, label: string): void {
  const url = `/api/media/${mediaId}/preview`;
  const fullImg = createEl('img', { src: url, alt: label, className: 'visor-imagen' });
  const btnDescargar = createEl('button', { className: 'boton', textContent: 'descargar' });
  btnDescargar.addEventListener('click', () => {
    trackImageDownload(url);
    const a = createEl('a', { href: url, download: label || 'imagen' });
    a.click();
  });
  const container = createEl('div', {}, fullImg, btnDescargar);
  createModal({ titulo: label, contenido: container, ancho: '800px' });
}
