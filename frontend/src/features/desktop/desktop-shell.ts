/* wandori.os — Desktop Shell
 * Shell reactivo del escritorio. Orquesta: menu bar, workspace, ventanas y taskbar.
 * Icon grid y taskbar están extraídos en módulos separados. */

import { createEl } from '../../utils/dom';
import { createDesktopMenuBar } from './components/desktop-menu-bar';
import { createDesktopWindow } from './components/desktop-window';
import { createShellProfile } from './desktop-shell-profile';
import { bindDesktopWindows } from './desktop-shell-windows';
import { reframeAllWindows, setWorkspaceBounds } from '../runtime/session/window-manager';
import { authStore } from '../../store';
import { openContextMenu } from './components/desktop-context-menu';
import { selectBackground } from '../runtime/selection-store';
import { makeDropTarget, onGlobalDrop } from './utils/icon-drag';
import { moveNodeToParent } from '../runtime/workspace/workspace-store';
import { createWorkspaceIconGrid } from './workspace-icon-grid';
import { createReactiveTaskbar } from './reactive-taskbar';

export interface DesktopShell {
  element: HTMLElement;
  contentWindow: HTMLElement;
  setProfileVisible(visible: boolean): void;
  destroy(): void;
}

function handleWorkspaceContextMenu(event: MouseEvent, workspace: HTMLElement, gridEl: HTMLElement): void {
  if (event.target !== workspace && event.target !== gridEl) return;
  event.preventDefault();
  selectBackground('desktop');
  openContextMenu({
    context: 'desktop',
    capability: authStore.get().capability,
    x: event.clientX,
    y: event.clientY,
  });
}

function bindWorkspaceContextMenu(workspace: HTMLElement, gridEl: HTMLElement): () => void {
  const handler = (event: MouseEvent): void => { handleWorkspaceContextMenu(event, workspace, gridEl); };
  workspace.addEventListener('contextmenu', handler);
  return () => { workspace.removeEventListener('contextmenu', handler); };
}

function observeWorkspaceSize(windowContainer: HTMLElement): () => void {
  // devicePixelRatio al abrir incluye el zoom del navegador de ese momento: es la base.
  // Cada cambio de zoom multiplica el DPR; el workspace lógico (CSS x DPR/DPRbase) queda
  // invariante y el reframe ya no encoge las ventanas abiertas (bug: Ctrl+ encogía Réplica).
  const dprBase = window.devicePixelRatio || 1;
  const resizeObserver = new ResizeObserver(() => {
    const z = (window.devicePixelRatio || 1) / dprBase;
    setWorkspaceBounds(
      windowContainer.clientWidth,
      windowContainer.clientHeight,
      Math.round(windowContainer.clientWidth * z),
      Math.round(windowContainer.clientHeight * z),
    );
    reframeAllWindows('sync');
  });
  resizeObserver.observe(windowContainer);
  return () => { resizeObserver.disconnect(); };
}

export function createDesktopShell(
  profile: HTMLElement,
  content: HTMLElement,
): DesktopShell {
  let destroyed = false;
  const shell = createEl('section', { className: 'desktop-shell', ariaLabel: 'Escritorio' });
  /* [297A-17] Skip-link: primer elemento tabulable del shell, visible solo al
   * recibir foco por teclado. `content` es el main con el outlet del router. */
  const skipLink = createEl('a', {
    className: 'skip-link',
    href: '#contenido-principal',
    textContent: 'saltar al contenido',
    'aria-label': 'Saltar al contenido principal',
  });
  content.id = content.id || 'contenido-principal';
  const workspace = createEl('div', { className: 'desktop-workspace' });
  const shellProfile = createShellProfile(profile);
  /* Ventana legacy para páginas no-app */
  const contentWindowHandle = createDesktopWindow({
    title: 'Documento',
    content,
    className: 'desktop-content-window',
    resizable: true,
  });
  const contentWindow = contentWindowHandle.element;
  contentWindow.classList.add('oculto');
  /* Icon grid reactivo */
  const iconGrid = createWorkspaceIconGrid({
    profile: () => { shellProfile.openOrFocus(); },
  });
  makeDropTarget({ el: workspace, dropId: 'desktop', context: 'desktop' });
  workspace.append(iconGrid.element, contentWindow);
  const stopContextMenu = bindWorkspaceContextMenu(workspace, iconGrid.element);
  const taskbar = createReactiveTaskbar();
  const stopGlobalDrop = onGlobalDrop((result) => {
    if (result.sourceId === result.targetId) return;
    moveNodeToParent(result.sourceId, result.targetId);
  });
  const menuBar = createDesktopMenuBar();
  shell.append(skipLink, menuBar.element, workspace, taskbar.element);
  /* Window container */
  const windowContainer = createEl('div', { className: 'desktop-windows-container' });
  workspace.appendChild(windowContainer);
  const stopResize = observeWorkspaceSize(windowContainer);
  const windows = bindDesktopWindows(windowContainer);

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    shellProfile.destroy();
    windows.destroy();
    stopGlobalDrop();
    iconGrid.destroy();
    taskbar.destroy();
    menuBar.destroy();
    stopResize();
    stopContextMenu();
    contentWindowHandle.destroy();
    shell.remove();
  }

  return {
    element: shell,
    contentWindow,
    setProfileVisible: (visible: boolean): void => { shellProfile.setVisible(visible); },
    destroy,
  };
}
