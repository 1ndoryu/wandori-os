/* wandori.os — Admin Panel
 * Panel de administración. Orquesta tabs y delega a módulos.
 * [Auditoría v4 §1.2] Migrado a createEl().
 * Contrato MountedView: devuelve element + actions + destroy; el estilo VST lo
 * aplica el shell según AppDefinition.estilo. */

import { SettingsService } from '../../services';
import { showProfile, siteConfig } from '../../store';
import { showToast } from '../../components/ui/toast';
import { createTextarea } from '../../components/ui/textarea';
import { safeClick, safeRun } from '../../utils/safe-async';
import { renderArticleList, openEditor, disposeAdminArticleLists } from './admin-articles';
import { renderProjectList, openProjectEditor, disposeAdminProjectLists } from './admin-projects';
import { renderProductList, openProductEditor, disposeAdminProductLists } from './admin-products';
import { createTabs, conectarTabPanel } from '../../components/ui/tabs';
import { crearPanelVst } from '../../components/ui/panel-vst';
import { createEl } from '../../utils/dom';

/** Cleanup de recursos editoriales antes de desmontar la página Admin. */
export function disposeAdminPage(page: HTMLElement): void {
  disposeAdminArticleLists(page);
  disposeAdminProjectLists(page);
  disposeAdminProductLists(page);
}

export interface AdminWindowView {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  readonly destroy: () => void;
}

/* [018A-1] Vista de Admin para el runtime de ventanas: la página y la franja
 * de acciones (síncrona) que el shell coloca debajo del body padded. El tab
 * activo rellena la franja; los tabs sin alta la ocultan. La franja VST
 * centra las acciones primarias, igual que el panel de la app. */
function setWindowActions(actionsBar: HTMLElement, buttons: HTMLElement[]): void {
  actionsBar.textContent = '';
  for (const button of buttons) actionsBar.appendChild(button);
  actionsBar.hidden = buttons.length === 0;
}

interface SitioTab {
  readonly element: HTMLElement;
  readonly createSaveAction: () => HTMLElement;
  readonly destroy: () => void;
}

function renderSitioTab(): SitioTab {
  const container = createEl('div', { className: 'admin-sitio vst-pila' });
  let stopped = false;
  let aboutContent = siteConfig.get().aboutContent;

  const estado = createEl('p', { className: 'cargando', textContent: 'cargando…' });
  const aboutArea = createTextarea({
    label: 'contenido about (html)',
    placeholder: '<h1>About</h1><p>Tu contenido...</p>',
    rows: 10,
    onInput: (v) => { aboutContent = v; },
  });
  const textarea = aboutArea.querySelector<HTMLTextAreaElement>('textarea');
  if (textarea) textarea.disabled = true;
  container.append(
    aboutArea,
    createEl('p', {
      className: 'vst-ayuda account-app__message',
      textContent: 'se muestra en la ventana About; su primer bloque es el texto de arriba del aside.',
    }),
    estado,
  );

  const btnGuardarSitio = createEl('button', { className: 'boton', textContent: 'guardar' });
  btnGuardarSitio.disabled = true;
  btnGuardarSitio.addEventListener('click', safeClick(async () => {
    const result = await safeRun(SettingsService.save({ about_content: aboutContent }), 'error al guardar');
    if (result.ok) {
      /* Conecta el guardado con el aside y la ventana About sin recargar. */
      siteConfig.update((s) => ({ ...s, aboutContent }));
      showToast('contenido actualizado');
    }
  }));

  /* Carga protegida: el textarea está deshabilitado hasta recibir el valor
   * remoto, así una respuesta tardía nunca pisa lo que la persona escribió. */
  void (async () => {
    const result = await safeRun(SettingsService.getPublic(), 'error al cargar');
    if (stopped) return;
    estado.remove();
    if (!result.ok) {
      container.appendChild(createEl('p', {
        className: 'vst-ayuda account-app__message',
        role: 'status',
        textContent: 'error al cargar la configuración del sitio; vuelve a abrir la pestaña.',
      }));
      return;
    }
    aboutContent = result.value.about_content || '';
    if (textarea) {
      textarea.value = aboutContent;
      textarea.disabled = false;
    }
    btnGuardarSitio.disabled = false;
  })();

  return {
    element: container,
    createSaveAction: () => btnGuardarSitio,
    destroy: () => { stopped = true; },
  };
}

interface SitioState {
  cleanup: (() => void) | null;
}

function mountAdminTab(
  name: string,
  contentArea: HTMLElement,
  actionsBar: HTMLElement,
  sitio: SitioState,
): void {
  disposeAdminPage(contentArea);
  sitio.cleanup?.();
  sitio.cleanup = null;
  contentArea.innerHTML = '';
  conectarTabPanel(contentArea, 'admin', name);
  if (name === 'sitio') {
    const tab = renderSitioTab();
    contentArea.appendChild(tab.element);
    sitio.cleanup = tab.destroy;
    setWindowActions(actionsBar, [tab.createSaveAction()]);
    return;
  }
  const lista = createEl('div', { className: 'admin-lista' });
  contentArea.appendChild(lista);
  if (name === 'articulos') {
    const btnNuevo = createEl('button', { className: 'boton', textContent: 'nuevo artículo' });
    btnNuevo.addEventListener('click', () => openEditor());
    setWindowActions(actionsBar, [btnNuevo]);
    void renderArticleList(lista);
  } else if (name === 'proyectos') {
    const btnNuevo = createEl('button', { className: 'boton', textContent: 'nuevo proyecto' });
    btnNuevo.addEventListener('click', () => openProjectEditor());
    setWindowActions(actionsBar, [btnNuevo]);
    void renderProjectList(lista);
  } else if (name === 'productos') {
    const btnNuevo = createEl('button', { className: 'boton', textContent: 'nuevo producto' });
    btnNuevo.addEventListener('click', () => openProductEditor());
    setWindowActions(actionsBar, [btnNuevo]);
    void renderProductList(lista);
  }
}

export function createAdminWindowView(): { element: HTMLElement; actions: HTMLElement; destroy: () => void } {
  showProfile.set(false);
  const panel = crearPanelVst({ ancho: 'ancho', className: 'admin-pagina' });
  const root = createEl('div', { className: 'app-contenedor' }, panel.root);
  /* Franja de acciones de la ventana: hija directa de .desktop-window, debajo
   * del body padded y fuera de su scroll. La rellena la pestaña activa. */
  const actionsBar = createEl('div', { className: 'desktop-window__actions' });
  actionsBar.hidden = true;
  const contentArea = createEl('div', { className: 'admin-contenido' });
  const sitio: SitioState = { cleanup: null };

  const tabs = createTabs({
    tabs: [
      { id: 'articulos', label: 'artículos' },
      { id: 'proyectos', label: 'proyectos' },
      { id: 'productos', label: 'productos' },
      { id: 'sitio', label: 'sitio' },
    ],
    initial: 'articulos',
    panelId: 'admin',
    label: 'Secciones de administración',
    onSwitch: (name) => mountAdminTab(name, contentArea, actionsBar, sitio),
  });
  panel.contenido.appendChild(contentArea);
  panel.root.prepend(tabs.el);

  return {
    element: root,
    actions: actionsBar,
    destroy: () => {
      sitio.cleanup?.();
      sitio.cleanup = null;
      disposeAdminPage(contentArea);
    },
  };
}
