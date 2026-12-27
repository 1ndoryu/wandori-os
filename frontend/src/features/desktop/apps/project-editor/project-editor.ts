/* wandori.os — Project Editor App
 * Programa editorial de proyectos.
 * Solo devuelve contenido; el shell crea la ventana y el chrome.
 * [297A-14] Extraído del modal Admin con lifecycle propio. */

import { ProjectService } from '../../../../services';
import { createInput } from '../../../../components/ui/input';
import { createTextarea } from '../../../../components/ui/textarea';
import { createSelect } from '../../../../components/ui/select';
import { createCoverField } from '../../../../components/ui/cover-field';
import { createEl } from '../../../../utils/dom';
import { createVacio } from '../../../../components/ui/empty-state';
import { crearPanelVst } from '../../../../components/ui/panel-vst';
import { safeClick, safeRun } from '../../../../utils/safe-async';
import { showToast } from '../../../../components/ui/toast';
import { tryCatch } from '../../../../utils/result';
import { publishProjectEditorSaved } from '../../../runtime/events/project-editor-events';
import { createProjectAutosave, type ProjectDraftPayload } from './project-editor-autosave';
import type { MountedView, RenderContext } from '../../../../core/lifecycle';
import type { Project } from '../../../../api/types';

interface ProjectEditorState {
  title: string;
  description: string;
  url: string;
  sortOrder: number;
  isVisible: boolean;
  currentProjectId?: string;
  autosave: ReturnType<typeof createProjectAutosave> | null;
  autosaveCleanup?: () => void;
  updateSaveLabel: () => void;
}

async function loadProject(ctx: RenderContext): Promise<Project | undefined> {
  const projectId = ctx.params?.projectId;
  if (!projectId) return undefined;
  const result = await tryCatch(ProjectService.getById(projectId, { signal: ctx.signal }));
  if (!result.ok) throw new Error('No se pudo cargar el proyecto');
  return result.value;
}

function createProjectFields(state: ProjectEditorState, scheduleAutosave: () => void): HTMLElement[] {
  const titleInput = createInput({
    label: 'titulo',
    placeholder: 'Título del proyecto',
    value: state.title,
    onInput: value => { state.title = value; scheduleAutosave(); },
  });
  const descriptionInput = createTextarea({
    label: 'descripcion',
    placeholder: 'Descripción del proyecto',
    value: state.description,
    rows: 3,
    onInput: value => { state.description = value; scheduleAutosave(); },
  });
  const urlInput = createInput({
    label: 'url',
    placeholder: 'Ejemplo: https://...',
    value: state.url,
    onInput: value => { state.url = value; scheduleAutosave(); },
  });
  const orderInput = createInput({
    label: 'orden',
    type: 'number',
    value: String(state.sortOrder),
    onInput: value => {
      const parsed = Number.parseInt(value, 10);
      state.sortOrder = Number.isFinite(parsed) ? parsed : 0;
      scheduleAutosave();
    },
  });
  const visibilitySelect = createSelect({
    label: 'visibilidad',
    options: [
      { value: 'visible', label: 'visible' },
      { value: 'hidden', label: 'oculto' },
    ],
    value: state.isVisible ? 'visible' : 'hidden',
    onChange: value => { state.isVisible = value === 'visible'; },
  });
  return [titleInput, descriptionInput, urlInput, orderInput, visibilitySelect];
}

async function saveProjectAction(
  state: ProjectEditorState,
  coverField: ReturnType<typeof createCoverField>,
  isActive: () => boolean,
): Promise<void> {
  if (!isActive()) return;
  if (!state.title.trim()) {
    showToast('el titulo es obligatorio');
    return;
  }
  state.autosave?.cancel();
  const projectData = {
    title: state.title.trim(),
    description: state.description,
    url: state.url.trim() || null,
    /* [018A-85] La portada vacía se manda como null para limpiarla en
     * actualizaciones; undefined en create se omite. */
    cover_image: coverField.getValue() ?? null,
    sort_order: state.sortOrder,
    is_visible: state.isVisible,
  };
  const request = state.currentProjectId
    ? ProjectService.update(state.currentProjectId, projectData)
    : ProjectService.create({
      title: projectData.title,
      description: projectData.description,
      url: projectData.url || undefined,
      cover_image: projectData.cover_image || undefined,
      sort_order: projectData.sort_order,
      is_visible: projectData.is_visible,
    });
  const result = await safeRun(request, 'error al guardar proyecto');
  if (!isActive() || !result.ok) return;
  const operation = state.currentProjectId ? 'updated' : 'created';
  state.currentProjectId = result.value.id;
  state.updateSaveLabel();
  publishProjectEditorSaved({ projectId: state.currentProjectId, operation });
  showToast(operation === 'updated' ? 'proyecto actualizado' : 'proyecto creado');
}

function createAutosaveForProject(
  state: ProjectEditorState,
  coverField: ReturnType<typeof createCoverField>,
  isActive: () => boolean,
): void {
  /* Autosave: guarda el contenido (título/descripción/url/portada/orden); la
   * visibilidad editorial solo cambia con el guardado manual explícito. */
  state.autosave = createProjectAutosave({
    getProjectId: () => state.currentProjectId,
    setProjectId: (id) => {
      state.currentProjectId = id;
      state.updateSaveLabel();
    },
    getPayload: (): ProjectDraftPayload => ({
      title: state.title,
      description: state.description,
      url: state.url,
      coverImage: coverField.getValue() ?? '',
      sortOrder: state.sortOrder,
    }),
    isActive,
  });
  state.autosaveCleanup = () => { state.autosave?.destroy(); };
}

async function hydrateProjectEditor(
  ctx: RenderContext,
  container: HTMLElement,
  actionsBar: HTMLElement,
  state: ProjectEditorState,
  isActive: () => boolean,
): Promise<void> {
  try {
    const project = await loadProject(ctx);
    if (!isActive()) return;
    state.title = project?.title || '';
    state.description = project?.description || '';
    state.url = project?.url || '';
    state.sortOrder = project?.sort_order ?? 0;
    state.isVisible = project?.is_visible ?? false;
    state.currentProjectId = project?.id;
    const scheduleAutosave = (): void => state.autosave?.schedule();
    /* [018A-85] La portada se gestiona con el componente compartido
     * cover-field; su estado interno lo lee getValue() al guardar. */
    const coverField = createCoverField(project?.cover_image || '', isActive, () => scheduleAutosave());
    const fields = createProjectFields(state, scheduleAutosave);
    const saveButton = createEl('button', {
      type: 'button',
      className: 'boton',
      textContent: state.currentProjectId ? 'guardar' : 'crear',
    });
    state.updateSaveLabel = () => {
      saveButton.textContent = state.currentProjectId ? 'guardar' : 'crear';
    };
    createAutosaveForProject(state, coverField, isActive);
    saveButton.addEventListener('click', safeClick(() => saveProjectAction(state, coverField, isActive)));
    container.textContent = '';
    container.append(fields[0], fields[1], fields[2], coverField.element, fields[3], fields[4]);
    /* [018A-1 F2] La acción primaria vive en la franja inferior. */
    actionsBar.textContent = '';
    actionsBar.append(saveButton);
    actionsBar.hidden = false;
  } catch {
    if (!isActive()) return;
    state.autosaveCleanup?.();
    state.autosaveCleanup = undefined;
    container.textContent = '';
    container.appendChild(createVacio('error al cargar el editor de proyectos'));
    actionsBar.hidden = true;
    actionsBar.textContent = '';
  }
}

/** Renderiza un editor de proyecto nuevo o existente como vista del OS. */
export function renderProjectEditor(ctx: RenderContext): MountedView {
  const panel = crearPanelVst({ ancho: 'ancho', className: 'project-editor' });
  const container = panel.contenido;
  container.appendChild(panel.cargando('cargando editor...'));
  /* [018A-1 F2] Franja de acciones inferior (chrome): síncrona para que el
   * shell la coloque; hydrate la rellena (crear/guardar) y la oculta mientras
   * carga o si falla. El body absorbe su scroll y la franja queda fija. */
  const actionsBar = createEl('div', { className: 'desktop-window__actions' });
  actionsBar.hidden = true;
  let disposed = false;
  const state: ProjectEditorState = {
    title: '', description: '', url: '', sortOrder: 0, isVisible: false,
    autosave: null, updateSaveLabel: () => {},
  };
  const isActive = (): boolean => !disposed && !ctx.signal.aborted;
  void hydrateProjectEditor(ctx, container, actionsBar, state, isActive);
  const abortHandler = (): void => {
    disposed = true;
    state.autosaveCleanup?.();
    state.autosaveCleanup = undefined;
  };
  ctx.signal.addEventListener('abort', abortHandler, { once: true });
  return {
    element: panel.root,
    actions: actionsBar,
    destroy: () => {
      disposed = true;
      ctx.signal.removeEventListener('abort', abortHandler);
      state.autosaveCleanup?.();
      state.autosaveCleanup = undefined;
    },
  };
}
