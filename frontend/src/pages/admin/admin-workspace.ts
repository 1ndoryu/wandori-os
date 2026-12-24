/* wandori.os — Admin Workspace (Escritorio)
 * Panel de gobernanza del workspace: estado actual de la release activa,
 * historial de versiones, validación dry-run y activación.
 * [028A-14] El caso de la Papelera desaparecida se evita desde aquí:
 * si la version activa no es la ultima publicada, el panel avisa. */

import { safeClick } from '../../utils/safe-async';
import { tryCatch } from '../../utils/result';
import { createEl } from '../../utils/dom';
import { createVacio } from '../../components/ui/empty-state';
import { showToast } from '../../components/ui/toast';
import { showConfirm } from '../../components/ui/confirm';
import { WorkspaceService } from '../../services';
import { publishWorkspace, fetchWorkspaceRelease, getTombstonedNodes, restoreNode } from '../../features/runtime/workspace/workspace-store';
import type { ReleaseValidation } from '../../services/workspace.service';

const escritorioCleanups = new WeakMap<HTMLElement, () => void>();
const escritorioGenerations = new WeakMap<HTMLElement, number>();

export function disposeEscritorio(container: HTMLElement): void {
  escritorioCleanups.get(container)?.();
  escritorioCleanups.delete(container);
  escritorioGenerations.delete(container);
}

export function disposeAdminWorkspaceLists(page: HTMLElement): void {
  page.querySelectorAll<HTMLElement>('.admin-escritorio').forEach(disposeEscritorio);
}

function formatFecha(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

/** [028A-14] Accion primaria de la franja de la ventana: publica el estado
 * actual del workspace (incluye el overlay) como nueva release. */
export function createPublicarAccion(): HTMLElement {
  const boton = createEl('button', { className: 'boton', textContent: '+ publicar release' });
  boton.addEventListener('click', safeClick(async () => {
    const resultado = await tryCatch(publishWorkspace());
    if (!resultado.ok) {
      showToast(`error al publicar: ${resultado.error}`);
      return;
    }
    if (resultado.value) showToast(`release v${resultado.value.version} publicada`);
    else showToast('no se publico ninguna release');
  }));
  return boton;
}

/** Renderiza la tarjeta de detalle de validacion debajo del historial. */
function renderDetalleValidacion(container: HTMLElement, generacion: number, validacion: ReleaseValidation): void {
  if (escritorioGenerations.get(container) !== generacion) return;
  const detalle = container.querySelector<HTMLElement>('.admin-escritorio-detalle');
  if (!detalle) return;
  detalle.textContent = '';
  detalle.appendChild(createEl('h4', { className: 'admin-escritorio-detalle-titulo', textContent: `validacion v${validacion.version}` }));
  if (validacion.valid) {
    detalle.appendChild(createEl('p', { className: 'admin-escritorio-detalle-ok', textContent: 'estructura validada: sin issues ni referencias rotas. lista para activar.' }));
    return;
  }
  if (validacion.issues.length > 0) {
    detalle.appendChild(createEl('p', { textContent: `issues estructurales (${validacion.issues.length}):` }));
    for (const issue of validacion.issues) {
      detalle.appendChild(createEl('div', { className: 'admin-escritorio-detalle-item', textContent: `${issue.node_id}: ${issue.message}` }));
    }
  }
  if (validacion.broken_refs.length > 0) {
    detalle.appendChild(createEl('p', { textContent: `referencias rotas (${validacion.broken_refs.length}):` }));
    for (const ref of validacion.broken_refs) {
      detalle.appendChild(createEl('div', { className: 'admin-escritorio-detalle-item', textContent: `${ref.label}: recurso ${ref.ref_id} no publicable` }));
    }
  }
}

interface WorkspaceControlView {
  active_version: number | null;
  active_node_count: number | null;
  active_published_at: string | null;
  latest_version: number | null;
  total_releases: number;
}

interface WorkspaceReleaseItem {
  version: number;
  node_count: number;
  published_at: string;
  is_active: boolean;
  /* [028A-14] Diff auditable ya persistido por el backend (summary/diff_from):
   * el panel lo muestra en vez de descartarlo al mapear el DTO. */
  diff_from: number | null;
  summary: Record<string, unknown> | null;
}

function idsDeSummary(summary: Record<string, unknown> | null | undefined, clave: string): string[] {
  const valor = summary?.[clave];
  return Array.isArray(valor) ? valor.filter((v): v is string => typeof v === 'string') : [];
}

/** [028A-14] Línea resumen del diff de una release: conteos por categoría. */
export function resumenDiffRelease(release: Pick<WorkspaceReleaseItem, 'summary' | 'diff_from'>): string {
  const added = idsDeSummary(release.summary, 'added').length;
  const removed = idsDeSummary(release.summary, 'removed').length;
  const modified = idsDeSummary(release.summary, 'modified').length;
  if (release.diff_from === null) {
    return added > 0 ? 'release inicial: ' + added + ' nodos añadidos' : '';
  }
  return 'diff desde v' + release.diff_from + ': +' + added + ' añadidos · −' + removed + ' quitados · ' + modified + ' modificados';
}

async function validateReleaseForAdmin(
  container: HTMLElement,
  generacion: number,
  version: number,
): Promise<void> {
  const resultado = await tryCatch(WorkspaceService.validateVersion(version));
  if (!resultado.ok) {
    showToast(`error al validar: ${resultado.error}`);
    return;
  }
  renderDetalleValidacion(container, generacion, resultado.value);
}

async function activateReleaseForAdmin(
  container: HTMLElement,
  version: number,
): Promise<void> {
  const confirmado = await showConfirm(`activar la version v${version}?`);
  if (!confirmado) return;
  const validacion = await tryCatch(WorkspaceService.validateVersion(version));
  if (!validacion.ok) {
    showToast(`error al validar: ${validacion.error}`);
    return;
  }
  if (!validacion.value.valid) {
    showToast('la version no es valida (usa "validar" para ver los issues)');
    return;
  }
  const resultado = await tryCatch(WorkspaceService.activateVersion(version));
  if (!resultado.ok) {
    showToast(resultado.error);
    return;
  }
  showToast(`v${version} activada`);
  /* [038A-2] Refresca el escritorio real: el contenido publicado debe
   * seguir visible tras activar otra versión (la materialización del
   * servidor lo garantiza, pero el store local debe re-fetch para que
   * el shell lo pinte sin depender del overlay del admin anterior). */
  await fetchWorkspaceRelease();
  await renderWorkspaceAdmin(container);
}

function renderWorkspaceControl(container: HTMLElement, control: WorkspaceControlView): void {
  container.appendChild(createEl('h3', { textContent: 'estado actual' }));
  const grid = createEl('div', { className: 'admin-workspace-grid' });
  const card = (etiqueta: string, valor: string): HTMLElement => (
    createEl('div', { className: 'admin-workspace-card' },
      createEl('span', { className: 'admin-workspace-card-etiqueta', textContent: etiqueta }),
      createEl('span', { className: 'admin-workspace-card-valor', textContent: valor }),
    )
  );
  grid.appendChild(card('version activa', control.active_version !== null ? `v${control.active_version}` : '—'));
  grid.appendChild(card('nodos activos', control.active_node_count !== null ? String(control.active_node_count) : '—'));
  grid.appendChild(card('publicada', control.active_published_at ? formatFecha(control.active_published_at) : '—'));
  grid.appendChild(card('ultima publicada', control.latest_version !== null ? `v${control.latest_version}` : '—'));
  grid.appendChild(card('releases', String(control.total_releases)));
  container.appendChild(grid);
  const activa = control.active_version;
  const ultima = control.latest_version;
  if (activa !== null && ultima !== null && activa !== ultima) {
    container.appendChild(createEl('div', {
      className: 'admin-escritorio-aviso',
      textContent: `la version activa (v${activa}) no es la ultima publicada (v${ultima}). revisa el historial: puede que falte contenido que si existia en otra version.`,
    }));
  }
}

function renderReleaseItem(
  container: HTMLElement,
  release: WorkspaceReleaseItem,
  generacion: number,
): void {
  const info = createEl('span', { textContent: `v${release.version} · ${release.node_count} nodos · ${formatFecha(release.published_at)}` });
  const acciones = createEl('div', { className: 'admin-acciones' });
  if (release.is_active) {
    info.textContent += ' · activa';
  } else {
    const btValidar = createEl('button', { type: 'button', className: 'boton boton-pequeno', textContent: 'validar' });
    btValidar.addEventListener('click', safeClick(() => validateReleaseForAdmin(container, generacion, release.version)));
    acciones.appendChild(btValidar);
    const btActivar = createEl('button', { type: 'button', className: 'boton boton-pequeno', textContent: 'activar' });
    btActivar.addEventListener('click', safeClick(() => activateReleaseForAdmin(container, release.version)));
    acciones.appendChild(btActivar);
  }
  const tag = createEl('span', {
    className: release.is_active ? 'tag-estado tag-estado--published' : 'tag-estado tag-estado--borrador',
    textContent: release.is_active ? 'activa' : 'inactiva',
  });
  const cabecera = createEl('div', { className: 'admin-workspace-item-cabecera' }, tag, info);
  const detalle = [cabecera];
  /* [028A-14] Diff visual: conteos y los ids de cada categoría. */
  const resumen = resumenDiffRelease(release);
  if (resumen) {
    detalle.push(createEl('div', { className: 'admin-workspace-diff', textContent: resumen }));
    const categorias: Array<[string, string]> = [['añadidos', 'added'], ['quitados', 'removed'], ['modificados', 'modified']];
    for (const [etiqueta, clave] of categorias) {
      const ids = idsDeSummary(release.summary, clave);
      if (ids.length > 0) {
        detalle.push(createEl('div', { className: 'admin-escritorio-detalle-item admin-workspace-diff-ids', textContent: etiqueta + ': ' + ids.join(', ') }));
      }
    }
  }
  container.appendChild(createEl('div', { className: 'admin-item admin-workspace-item' }, ...detalle, acciones));
}

/** [028A-14] Nodos ocultos del overlay vigente (tombstones): mismo origen
 * que la Papelera (getTombstonedNodes sobre release+overlay locales), con
 * acción de restaurar reutilizando restoreNode de overlay-mutations. */
function renderSeccionTombstones(container: HTMLElement, generacion: number): void {
  container.appendChild(createEl('h3', { className: 'mt-lg', textContent: 'nodos ocultos (tombstones)' }));
  const ocultos = getTombstonedNodes();
  if (ocultos.length === 0) {
    container.appendChild(createVacio('sin nodos ocultos'));
    return;
  }
  for (const nodo of ocultos) {
    const btRestaurar = createEl('button', { type: 'button', className: 'boton boton-pequeno', textContent: 'restaurar' });
    btRestaurar.addEventListener('click', safeClick(async () => {
      if (escritorioGenerations.get(container) !== generacion) return;
      restoreNode(nodo.id);
      showToast('nodo restaurado: ' + nodo.label);
      await renderWorkspaceAdmin(container);
    }));
    const acciones = createEl('div', { className: 'admin-acciones' }, btRestaurar);
    container.appendChild(createEl('div', { className: 'admin-item admin-workspace-item' },
      createEl('span', { textContent: nodo.label + ' (' + nodo.id + ')' }), acciones));
  }
}

/** Renderiza el estado actual (control) + historial de releases. */
export async function renderWorkspaceAdmin(container: HTMLElement): Promise<void> {
  const generacion = (escritorioGenerations.get(container) ?? 0) + 1;
  escritorioGenerations.set(container, generacion);
  container.className = 'admin-lista admin-escritorio';
  container.textContent = '';
  container.appendChild(createEl('p', { className: 'cargando', textContent: 'cargando...' }));
  const controlResult = await tryCatch(WorkspaceService.getControl());
  if (escritorioGenerations.get(container) !== generacion) return;
  if (!controlResult.ok) {
    container.textContent = '';
    container.appendChild(createVacio('error al acceder a la gobernanza del workspace'));
    return;
  }
  const historialResult = await tryCatch(WorkspaceService.listReleases());
  if (escritorioGenerations.get(container) !== generacion) return;
  container.textContent = '';
  renderWorkspaceControl(container, controlResult.value);
  container.appendChild(createEl('h3', { className: 'mt-lg', textContent: 'historial de versiones' }));
  if (!historialResult.ok) {
    container.appendChild(createVacio('no se pudo cargar el historial'));
    return;
  }
  const releases = historialResult.value;
  if (releases.length === 0) {
    container.appendChild(createVacio('aun no hay releases publicadas'));
  }
  for (const release of releases) renderReleaseItem(container, release, generacion);
  renderSeccionTombstones(container, generacion);
  /* Detalle de validacion (se rellena al pulsar "validar"). */
  container.appendChild(createEl('div', { className: 'admin-escritorio-detalle' }));
}
