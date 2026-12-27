/* wandori.os — Mobile Shell
 * Presentación móvil del mismo runtime del OS: launcher + vista full-screen.
 * Las apps entregan el mismo MountedView que desktop; este módulo coordina
 * navegación, stack y lifecycle. [297A-12 §2–4] */

import { createEl } from '../../utils/dom';
import { getCurrentPathname } from '../../utils/viewport';
import { getCanonicalAppPath, type AppOpenHistory } from '../runtime/session/deep-links';
import { AppRegistry } from '../runtime/apps/app-registry';
import { createAppHeader, createNavigation } from './mobile-chrome';
import { isInternalPushHistoryEntry, navigate, replacePath } from '../../router';
import type { MountedView } from '../../core/lifecycle';
import { workspaceStore } from '../runtime/workspace/workspace-store';
import {
  clearMobileStack,
  getTopMobileApp,
  mobileStackStore,
  openMobileApp,
  openMobileView,
  popMobileApp,
  type MobileStackEntry,
} from './mobile-stack';
import { createMobileLauncher, type MobileLauncher } from './mobile-launcher';

export interface MobileShell {
  readonly element: HTMLElement;
  readonly routerOutlet: HTMLElement;
  readonly setLegacyContentVisible: (visible: boolean) => void;
  readonly destroy: () => void;
  readonly openApp: (appId: string, params?: Readonly<Record<string, string>>, options?: { history?: AppOpenHistory }) => Promise<void>;
  readonly openProfile: () => Promise<void>;
  readonly goHome: () => void;
  readonly goBack: () => void;
}

interface MobileShellState {
  viewport: HTMLElement;
  routerOutlet: HTMLElement;
  profile: HTMLElement;
  onToggleExternalNav: () => void;
  currentView: HTMLElement | null;
  launcher: MobileLauncher | null;
  legacyContentVisible: boolean;
  destroyed: boolean;
  pendingControllers: Set<AbortController>;
}

async function openMobileShellApp(
  state: MobileShellState,
  appId: string,
  params?: Readonly<Record<string, string>>,
  historyOptions: { history?: AppOpenHistory } = {},
): Promise<void> {
  if (state.destroyed) return;
  await openMobileApp(appId, params, historyOptions);
}

async function openMobileShellProfile(state: MobileShellState): Promise<void> {
  if (state.destroyed) return;
  const controller = new AbortController();
  state.pendingControllers.add(controller);
  const view: MountedView = { element: state.profile };
  try {
    await openMobileView('profile', 'Perfil', view, undefined, true, 'full-bleed', controller);
  } finally {
    state.pendingControllers.delete(controller);
  }
}

function clearLauncherResources(state: MobileShellState): void {
  state.launcher?.destroy();
  state.launcher = null;
}

function renderMobileLauncher(state: MobileShellState): HTMLElement {
  clearLauncherResources(state);
  state.launcher = createMobileLauncher({
    openApp: (appId, params) => openMobileShellApp(state, appId, params),
    openProfile: () => openMobileShellProfile(state),
    onToggleExternalNav: state.onToggleExternalNav,
  });
  return state.launcher.element;
}

function renderCurrentEntry(state: MobileShellState, entry: MobileStackEntry | undefined): void {
  if (entry || state.legacyContentVisible) clearLauncherResources(state);
  if (state.currentView) state.currentView.remove();
  if (entry) {
    state.routerOutlet.classList.add('oculto');
    const contentClass = entry.layout === 'full-bleed'
      ? 'movilApp__contenido movilApp__contenido--fullBleed'
      : 'movilApp__contenido';
    const contenido = createEl('div', { className: contentClass }, entry.view.element);
    /* Mismo scope VST que en escritorio: lo decide AppRegistry.estilo. */
    if (AppRegistry.get(entry.appId)?.estilo === 'vst') {
      contenido.setAttribute('data-estilo', 'vst');
      entry.view.actions?.setAttribute('data-estilo', 'vst');
    }
    const app = createEl('div', { className: 'movilApp' },
      createAppHeader(entry.title),
      contenido,
    );
    /* [018A-1 F1] La franja de acciones es el mismo slot que desktop: la
     * app la aporta en MountedView.actions y ambas presentaciones la
     * colocan como barra inferior fija (fuera del scroll del contenido),
     * sin duplicar lógica por plataforma. Si la app no aporta acciones,
     * no hay tercera fila. */
    if (entry.view.actions) app.appendChild(entry.view.actions);
    state.currentView = app;
    state.viewport.prepend(app);
  } else if (state.legacyContentVisible) {
    state.routerOutlet.classList.remove('oculto');
    state.currentView = state.routerOutlet;
    state.viewport.prepend(state.routerOutlet);
  } else {
    state.routerOutlet.classList.add('oculto');
    state.currentView = renderMobileLauncher(state);
    state.viewport.prepend(state.currentView);
  }
  const navigation = state.viewport.querySelector('.movilNavegacion');
  navigation?.remove();
  state.viewport.appendChild(createNavigation(
    Boolean(entry),
    () => { goBackInShell(state); },
    () => { goHomeInShell(state); },
  ));
  state.routerOutlet.setAttribute('aria-hidden', entry || !state.legacyContentVisible ? 'true' : 'false');
}

function syncPathToTopMobileApp(): void {
  const top = getTopMobileApp();
  const app = top ? AppRegistry.get(top.appId) : undefined;
  const targetPath = app ? getCanonicalAppPath(app, top?.params) ?? '/' : '/';
  if (getCurrentPathname() !== targetPath) replacePath(targetPath);
}

function goBackInShell(state: MobileShellState): void {
  if (state.destroyed) return;
  const entry = getTopMobileApp();
  if (!entry) return;
  const app = AppRegistry.get(entry.appId);
  const canonicalPath = app ? getCanonicalAppPath(app, entry.params) : null;
  const ownsCurrentHistoryEntry = Boolean(
    canonicalPath
    && canonicalPath === getCurrentPathname()
    && isInternalPushHistoryEntry(),
  );
  if (ownsCurrentHistoryEntry) {
    popMobileApp({ preserveHistoryUrl: true });
    history.back();
  } else {
    popMobileApp();
    syncPathToTopMobileApp();
  }
}

function goHomeInShell(state: MobileShellState): void {
  if (state.destroyed) return;
  clearMobileStack();
  if (getCurrentPathname() !== '/') navigate('/');
}

function setLegacyContentVisibleInShell(state: MobileShellState, visible: boolean): void {
  if (state.destroyed) return;
  state.legacyContentVisible = visible;
  if (!getTopMobileApp()) renderCurrentEntry(state, undefined);
}

export function createMobileShell(
  profile: HTMLElement,
  onToggleExternalNav: () => void,
): MobileShell {
  const shell = createEl('section', { className: 'movilOs', ariaLabel: 'Sistema móvil' });
  const viewport = createEl('div', { className: 'movilOs__viewport' });
  const routerOutlet = createEl('main', {
    className: 'movilOs__routerOutlet',
    ariaHidden: 'true',
  });
  const state: MobileShellState = {
    viewport,
    routerOutlet,
    profile,
    onToggleExternalNav,
    currentView: null,
    launcher: null,
    legacyContentVisible: false,
    destroyed: false,
    pendingControllers: new Set<AbortController>(),
  };
  const stopStack = mobileStackStore.subscribe((stack) => renderCurrentEntry(state, stack.at(-1)));
  const stopWorkspace = workspaceStore.subscribe(() => {
    if (!getTopMobileApp() && !state.legacyContentVisible) renderCurrentEntry(state, undefined);
  });

  async function openApp(
    appId: string,
    params?: Readonly<Record<string, string>>,
    options: { history?: AppOpenHistory } = {},
  ): Promise<void> {
    await openMobileShellApp(state, appId, params, options);
  }

  async function openProfile(): Promise<void> {
    await openMobileShellProfile(state);
  }

  function goHome(): void { goHomeInShell(state); }
  function goBack(): void { goBackInShell(state); }
  function setLegacyContentVisible(visible: boolean): void {
    setLegacyContentVisibleInShell(state, visible);
  }

  function destroy(): void {
    if (state.destroyed) return;
    state.destroyed = true;
    stopStack();
    stopWorkspace();
    clearLauncherResources(state);
    for (const controller of state.pendingControllers) controller.abort();
    state.pendingControllers.clear();
    clearMobileStack();
    state.currentView?.remove();
    state.currentView = null;
  }

  shell.append(viewport);
  return { element: shell, routerOutlet, setLegacyContentVisible, destroy, openApp, openProfile, goHome, goBack };
}
