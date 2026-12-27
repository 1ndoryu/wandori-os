/* wandori.os — Admin Projects
 * Listado/orquestador de proyectos; el editor vive en la app lazy `project-editor`.
 * [297A-14] No crea modales ni contiene el formulario editorial. */

import { createEl } from '../../utils/dom';
import { ProjectService } from '../../services';
import { showToast } from '../../components/ui/toast';
import { subscribeProjectEditorSaved } from '../../features/runtime/events/project-editor-events';
import type { Project } from '../../api/types';
import { createAdminList } from './admin-list';

function openProjectEditorDeferred(project?: Project): void {
  void import('../../features/runtime/session/route-app-adapter')
    .then(({ openAppWindow }) => {
      const params = project ? { projectId: project.id } : undefined;
      return openAppWindow('project-editor', params);
    })
    .catch(() => {
      showToast('no se pudo abrir el editor de proyectos');
    });
}

export { openProjectEditorDeferred as openProjectEditor };

const projectList = createAdminList<Project>({
  key: 'projects',
  emptyText: 'no hay proyectos',
  errorText: 'error al cargar proyectos',
  confirmDelete: (project) => `eliminar "${project.title}"?`,
  deleteToast: 'proyecto eliminado',
  load: () => ProjectService.listAll(),
  subscribe: subscribeProjectEditorSaved,
  renderInfo: (project) => createEl('span', {
    textContent: `${project.title}${project.is_visible ? '' : ' (oculto)'}`,
  }),
  onEdit: (project) => openProjectEditorDeferred(project),
  onDelete: (project) => ProjectService.delete(project.id),
});

export function disposeProjectList(container: HTMLElement): void {
  projectList.dispose(container);
}

export function disposeAdminProjectLists(page: HTMLElement): void {
  projectList.disposePage(page);
}

export function renderProjectList(container: HTMLElement): Promise<void> {
  return projectList.render(container);
}
