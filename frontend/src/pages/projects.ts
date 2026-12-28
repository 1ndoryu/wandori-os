/* wandori.os — Projects Page
 * Lista minimalista de proyectos con links.
 * [Auditoría v4 §1.2] Migrado a createEl().
 * [VIS-2026-12-28] En modo visibilidad (admin) incluye privados atenuados. */

import { ProjectService } from '../services';
import { updateMeta, setPageJsonLd } from '../features/seo/meta';
import { showProfile } from '../store';
import { createEl, createExternalLink } from '../utils/dom';
import { createVacio } from '../components/ui/empty-state';
import { tryCatch } from '../utils/result';
import { siteName, siteUrl } from '../features/site';
import { aplicarAtributosVisibilidad } from '../features/visibility/insignia';
import { enlazarMenuVisibilidad } from '../features/visibility/menu';
import { esAdminActual, modoVisibilidadStore, suscribirVisibilidad } from '../features/visibility/store';
import type { EstadoVisibilidad } from '../features/visibility/registro';

function pintarProyectosDemo(page: HTMLElement): void {
  const demoProjects = [
    { title: siteName(), description: 'este sitio. blog/portfolio minimalista construido con rust y vanilla ts.', url: siteUrl() },
    { title: 'glory-sentinel', description: 'extension vscode para deteccion de violaciones de diseno en tiempo real.', url: 'https://github.com/1ndoryu/glory-sentinel' },
    { title: 'coolify-manager-rs', description: 'cli en rust para gestionar deploys en coolify via api.', url: 'https://github.com/1ndoryu/coolify-manager-rs' },
  ];
  const lista = createEl('div');
  for (const project of demoProjects) {
    const info = createEl('div', {},
      createEl('span', { className: 'proyecto-titulo', textContent: project.title }),
      createEl('p', { className: 'proyecto-descripcion', textContent: project.description }),
    );
    const item = createEl('div', { className: 'proyecto-item' }, info);
    if (project.url) item.appendChild(createExternalLink(project.url, 'ver', 'proyecto-link'));
    lista.appendChild(item);
  }
  page.appendChild(lista);
}

type ItemProyecto = Awaited<ReturnType<typeof ProjectService.list>>[number] | Awaited<ReturnType<typeof ProjectService.listAll>>[number];

function crearItemProyecto(project: ItemProyecto, modo: boolean): HTMLElement {
  const info = createEl('div', {});
  if (project.cover_image) {
    info.appendChild(createEl('img', { className: 'proyecto-imagen', src: project.cover_image, alt: '' }));
  }
  info.appendChild(createEl('span', { className: 'proyecto-titulo', textContent: project.title }));
  if (project.description) {
    info.appendChild(createEl('p', { className: 'proyecto-descripcion', textContent: project.description }));
  }
  const item = createEl('div', { className: 'proyecto-item' }, info);
  if (project.url) item.appendChild(createExternalLink(project.url, 'ver', 'proyecto-link'));
  if (modo) {
    const visible = (project as { is_visible?: boolean }).is_visible !== false;
    const estado: EstadoVisibilidad = visible ? 'publico' : 'privado';
    item.classList.add('visibilidad-ancla');
    aplicarAtributosVisibilidad(item, 'project', project.id, estado);
    enlazarMenuVisibilidad(item, () => ({
      kind: 'project',
      key: project.id,
      title: project.title,
      estado,
      esPublico: visible,
    }));
  }
  return item;
}

export async function renderProjects(): Promise<HTMLElement> {
  showProfile.set(true);
  updateMeta({ title: 'proyectos', description: 'proyectos y trabajo de wandorius' });
  setPageJsonLd('proyectos', 'proyectos y trabajo de wandorius');

  /* [317A-2] pagina-contenido llena el area de contenido para centrar los estados vacios. */
  const page = createEl('div', { className: 'pagina-contenido' });
  let seq = 0;

  async function cargar(): Promise<void> {
    const actual = ++seq;
    page.replaceChildren(createEl('p', { className: 'cargando', textContent: 'cargando...' }));
    const modo = esAdminActual() && modoVisibilidadStore.get();
    const projectsResult = await tryCatch(modo ? ProjectService.listAll() : ProjectService.list());
    if (actual !== seq || !page.isConnected) return;
    if (!projectsResult.ok) {
      /* API no disponible: fuera de desarrollo no se fingen datos de ejemplo. */
      page.innerHTML = '';
      if (!import.meta.env.DEV) {
        page.appendChild(createVacio('no hay proyectos todavia'));
        return;
      }

      pintarProyectosDemo(page);
      return;
    }

    const projects = projectsResult.value;
    page.innerHTML = '';

    if (projects.length === 0) {
      page.appendChild(createVacio('no hay proyectos todavia'));
      return;
    }

    const lista = createEl('div');

    for (const project of projects) lista.appendChild(crearItemProyecto(project, modo));

    page.appendChild(lista);
  }

  await cargar();
  const dejarVisibilidad = suscribirVisibilidad(() => {
    if (!page.isConnected) {
      dejarVisibilidad();
      return;
    }
    void cargar();
  });

  return page;
}
