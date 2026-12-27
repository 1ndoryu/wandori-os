/* wandori.os — Admin Panel
 * Panel de administración. Orquesta tabs y delega a módulos.
 * [Auditoría v4 §1.2] Migrado a createEl(). */

import { SettingsService, AnalyticsService } from '../../services';
import { showProfile } from '../../store';
import { showToast } from '../../components/ui/toast';
import { createTextarea } from '../../components/ui/textarea';
import { createProfileSettingsPanel } from '../../features/settings/profile-settings';
import { safeClick, safeRun, safeEffect } from '../../utils/safe-async';
import { renderArticleList, openEditor, disposeAdminArticleLists } from './admin-articles';
import { renderProjectList, openProjectEditor, disposeAdminProjectLists } from './admin-projects';
import { renderProductList, openProductEditor, disposeAdminProductLists } from './admin-products';
import { createTabs } from '../../components/ui/tabs';
import { createVacio } from '../../components/ui/empty-state';
import { createEl } from '../../utils/dom';

/** Cleanup de recursos editoriales antes de desmontar la página Admin. */
export function disposeAdminPage(page: HTMLElement): void {
  disposeAdminArticleLists(page);
  disposeAdminProjectLists(page);
  disposeAdminProductLists(page);
}

/* [018A-1] Vista de Admin para el runtime de ventanas: devuelve la página
 * (async) y la franja de acciones (síncrona) que el shell coloca debajo del
 * body padded. El tab activo rellena la franja; los tabs sin alta la
 * ocultan. Los botones de acción primaria van al final (derecha). */
function setWindowActions(actionsBar: HTMLElement, buttons: HTMLElement[]): void {
  actionsBar.textContent = '';
  for (const button of buttons) actionsBar.appendChild(button);
  actionsBar.hidden = buttons.length === 0;
}

function switchTab(
  name: string,
  page: HTMLElement,
  contentArea: HTMLElement,
  actionsBar: HTMLElement,
): void {
  disposeAdminPage(page);
  contentArea.innerHTML = '';
  contentArea.id = `admin-${name}`;
  switch (name) {
    case 'articulos': {
      const lista = createEl('div', { className: 'admin-lista' });
      contentArea.appendChild(lista);
      renderArticleList(lista);
      const btnNuevo = createEl('button', { className: 'boton', textContent: 'nuevo artículo' });
      btnNuevo.addEventListener('click', () => openEditor());
      setWindowActions(actionsBar, [btnNuevo]);
      break;
    }
    case 'proyectos': {
      const lista = createEl('div', { className: 'admin-lista' });
      contentArea.appendChild(lista);
      renderProjectList(lista);
      const btnNuevo = createEl('button', { className: 'boton', textContent: 'nuevo proyecto' });
      btnNuevo.addEventListener('click', () => openProjectEditor());
      setWindowActions(actionsBar, [btnNuevo]);
      break;
    }
    case 'productos': {
      const lista = createEl('div', { className: 'admin-lista' });
      contentArea.appendChild(lista);
      renderProductList(lista);
      const btnNuevo = createEl('button', { className: 'boton', textContent: 'nuevo producto' });
      btnNuevo.addEventListener('click', () => openProductEditor());
      setWindowActions(actionsBar, [btnNuevo]);
      break;
    }
    case 'fuentes':
      contentArea.appendChild(createProfileSettingsPanel());
      setWindowActions(actionsBar, []);
      break;
    case 'sitio': {
      const sitio = renderSitioTab();
      contentArea.appendChild(sitio.element);
      setWindowActions(actionsBar, [sitio.createSaveAction()]);
      break;
    }
    case 'estadisticas':
      renderEstadisticasTab(contentArea);
      setWindowActions(actionsBar, []);
      break;
  }
}

/* [018A-1] Vista de Admin para el runtime de ventanas: devuelve la página
 * (async) y la franja de acciones (síncrona) que el shell coloca debajo del
 * body padded. El tab activo rellena la franja; los tabs sin alta la
 * ocultan. Los botones de acción primaria van al final (derecha). */
export function createAdminWindowView(): { page: Promise<HTMLElement>; actions: HTMLElement } {
  showProfile.set(false);
  const page = createEl('div', { className: 'admin-pagina', 'data-estilo': 'vst' });
  /* Franja de acciones de la ventana: hija directa de .desktop-window, debajo
   * del body padded y fuera de su scroll. La rellena switchTab según el tab. */
  const actionsBar = createEl('div', { className: 'desktop-window__actions', 'data-estilo': 'vst' });
  actionsBar.hidden = true;
  const contentArea = createEl('div', { id: 'admin-articulos', className: 'admin-contenido' });
  const tabs = createTabs({
    tabs: [
      { id: 'articulos', label: 'artículos' },
      { id: 'proyectos', label: 'proyectos' },
      { id: 'productos', label: 'productos' },
      { id: 'fuentes', label: 'fuentes' },
      { id: 'sitio', label: 'sitio' },
      { id: 'estadisticas', label: 'estadísticas' },
    ],
    initial: 'articulos',
    onSwitch: (name) => switchTab(name, page, contentArea, actionsBar),
  });
  page.append(tabs.el, contentArea);
  return { page: Promise.resolve(page), actions: actionsBar };
}

/* [legacy] Ruta /admin del router (sin ventana): solo el contenido. La franja
 * de acciones pertenece al chrome de la ventana, no a la página en sí. */
export async function renderAdmin(): Promise<HTMLElement> {
  return createAdminWindowView().page;
}

function renderSitioTab(): { element: HTMLElement; createSaveAction: () => HTMLElement } {
  const container = createEl('div', { className: 'admin-sitio' });
  container.appendChild(createEl('h3', { textContent: 'contenido del sitio' }));

  let aboutContent = '';
  const aboutArea = createTextarea({
    label: 'contenido about (html)',
    placeholder: '<h1>about</h1><p>tu contenido...</p>',
    rows: 8,
    onInput: (v) => { aboutContent = v; },
  });
  container.appendChild(aboutArea);

  safeEffect(async () => {
    const s = await SettingsService.getPublic();
    aboutContent = s.about_content || '';
    const textarea = aboutArea.querySelector('textarea');
    if (textarea) textarea.value = aboutContent;
  })();

  /* [018A-1 F3] El botón se crea aquí (closure sobre aboutContent) pero el
   * shell lo coloca en la franja de la ventana vía setWindowActions. */
  const btnGuardarSitio = createEl('button', { className: 'boton', textContent: 'guardar' });
  btnGuardarSitio.addEventListener('click', safeClick(async () => {
    const result = await safeRun(SettingsService.save({ about_content: aboutContent }), 'error al guardar');
    if (result.ok) showToast('contenido actualizado');
  }));
  return { element: container, createSaveAction: () => btnGuardarSitio };
}

function renderEstadisticasTab(contentArea: HTMLElement): void {
  const statsContainer = createEl('div', { className: 'admin-estadisticas' });
  statsContainer.innerHTML = '<p class="cargando">cargando...</p>';
  contentArea.appendChild(statsContainer);

  AnalyticsService.getStats().then(stats => {
    statsContainer.innerHTML = '';
    const grid = createEl('div', { className: 'stats-grid' });
    const metrics = [
      { valor: stats.total_page_views, etiqueta: 'page views' },
      { valor: stats.total_clicks, etiqueta: 'clicks' },
      { valor: stats.total_downloads, etiqueta: 'descargas' },
      { valor: stats.total_purchases, etiqueta: 'compras' },
    ];

    for (const m of metrics) {
      const item = createEl('div', { className: 'stats-item' },
        createEl('div', { className: 'stats-valor', textContent: String(m.valor) }),
        createEl('div', { className: 'stats-etiqueta', textContent: m.etiqueta }),
      );
      grid.appendChild(item);
    }
    statsContainer.appendChild(grid);

    if (stats.top_articles.length > 0) {
      statsContainer.appendChild(createEl('h3', { textContent: 'artículos más vistos' }));
      for (const art of stats.top_articles) {
        const item = createEl('div', { className: 'admin-item' },
          createEl('span', { textContent: art.title }),
          createEl('span', { textContent: `${art.views} views` }),
        );
        statsContainer.appendChild(item);
      }
    }
  }).catch(() => {
    /* [317A-2] Estado de error via componente universal (en vez de innerHTML). */
    statsContainer.replaceChildren(createVacio('error al cargar estadísticas'));
  });
}
