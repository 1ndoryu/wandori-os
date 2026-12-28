import { initRouter, refreshRoute, setOutlet } from '../router';
import { createDesktopShell } from '../features/desktop/desktop-shell';
import { createMobileShell } from '../features/mobile/mobile-shell';
import { initKeyboardShortcuts } from '../features/runtime/commands';
import { CommandRegistry } from '../features/runtime/command-registry';
import {
  initRouteAppAdapter, setMobileOpenHandler, openAppWindow,
} from '../features/runtime/session/route-app-adapter';
import { initWindowUrlSync } from '../features/runtime/session/window-url-sync';
import { initWindowSessionPersistence } from '../features/runtime/session/window-session';
import { restoreWindowSession } from '../features/runtime/session/window-session-restore';
import { AppRegistry } from '../features/runtime/apps/app-registry';
import { puedeAbrirApp } from '../features/visibility/store';
import { getTopMobileApp } from '../features/mobile/mobile-stack';
import { closeAllWindows, windowStore } from '../features/runtime/session/window-manager';
import {
  captureTransientState, clearTransientState, discardTransientState,
  restoreTransientState, type TransientStateKey,
} from '../features/runtime/transient-state';
import { logger } from '../services/support/logger';

export interface PresentationController {
  mountInitial(): void;
  initRouting(): Promise<void>;
  bindMediaQuery(): void;
  updateContentVisibility(path: string, showEntries: boolean): void;
  setProfileVisible(visible: boolean): void;
  stop(): void;
}

interface PresentationState {
  columnaDerecha: HTMLElement;
  profile: HTMLElement;
  contenido: HTMLElement;
  isMobile: boolean;
  desktop: ReturnType<typeof createDesktopShell> | null;
  mobile: ReturnType<typeof createMobileShell> | null;
  stopKeyboard: (() => void) | undefined;
  transitionRequest: number;
  transitionQueue: Promise<void>;
  stopWindowUrlSync: ReturnType<typeof initWindowUrlSync> | null;
  stopWindowSession: ReturnType<typeof initWindowSessionPersistence> | null;
  stopRouteAdapter: (() => void) | null;
  stopRouter: (() => void) | null;
  cleanupMediaQuery: (() => void) | null;
}

interface TransitionPlan {
  activeProfile: boolean;
  activeAppId: string | undefined;
  activeParams: Record<string, string> | undefined;
  transientKey: TransientStateKey;
  transientRoot: HTMLElement | undefined;
}

function mountPresentation(state: PresentationState, mobileMode: boolean): void {
  state.isMobile = mobileMode;
  if (mobileMode) {
    state.mobile = createMobileShell(state.profile, () => {
      void CommandRegistry.execute('navigation:toggle-external-nav');
    });
    state.columnaDerecha.appendChild(state.mobile.element);
  } else {
    state.desktop = createDesktopShell(state.profile, state.contenido);
    state.columnaDerecha.appendChild(state.desktop.element);
    state.stopKeyboard = initKeyboardShortcuts();
  }
  setOutlet(state.mobile?.routerOutlet ?? state.contenido);
  setMobileOpenHandler(state.mobile?.openApp ?? null);
}

function unmountPresentation(state: PresentationState): void {
  setMobileOpenHandler(null);
  state.stopKeyboard?.();
  state.stopKeyboard = undefined;
  if (state.desktop) {
    closeAllWindows();
    state.desktop.destroy();
    state.desktop = null;
  }
  if (state.mobile) {
    state.mobile.destroy();
    state.mobile = null;
  }
}

function updateContentVisibility(state: PresentationState, path: string, showEntries: boolean): void {
  /* Control de visibilidad del contenido principal (legacy outlet):
   * Se oculta cuando la ruta es manejada por una app del runtime (ventana propia),
   * o en home cuando las entradas están desactivadas. */
  /* VIS-2026-12-28: una app/pagina privada fuera del modo no se abre; su
   * ruta muestra el 404 del router, asi que el outlet debe quedar visible. */
  const app = AppRegistry.findByRoute(path);
  const isAppRoute = !!app && puedeAbrirApp(app);
  if (!state.desktop) {
    state.mobile?.setLegacyContentVisible(path !== '/' && !isAppRoute);
    return;
  }
  const isHome = path === '/';
  state.desktop.contentWindow.classList.toggle('oculto', isAppRoute || (isHome && !showEntries));
}

function buildTransitionPlan(state: PresentationState, currentPath: string): TransitionPlan {
  const focusedWindow = windowStore.get().find(win => win.focused);
  const activeMobile = getTopMobileApp();
  /* Perfil solo es la presentación inicial del OS; una ruta legacy activa
   * debe conservar su outlet aunque Perfil haya quedado enfocado en desktop. */
  const activeProfile = currentPath === '/' && (focusedWindow?.instanceId === 'shell-profile' || activeMobile?.appId === 'profile');
  /* Perfil pertenece al chrome del shell, no al catálogo de apps. Nunca
   * debe convertir una ruta legacy en una transición de app runtime. */
  const activeRuntimeWindow = focusedWindow?.instanceId === 'shell-profile' ? undefined : focusedWindow;
  const activeRuntimeMobile = activeMobile?.appId === 'profile' ? undefined : activeMobile;
  const activeAppId = activeRuntimeWindow?.appId ?? activeRuntimeMobile?.appId;
  const activeParams = activeRuntimeWindow?.params ?? activeRuntimeMobile?.params;
  const transientKey: TransientStateKey = activeAppId
    ? { appId: activeAppId, params: activeParams ? { ...activeParams } : undefined }
    : { appId: `legacy:${currentPath}` };
  const transientRoot = activeAppId
    ? (focusedWindow?.content ?? activeMobile?.view.element)
    : (state.desktop?.contentWindow ?? state.mobile?.routerOutlet);
  return { activeProfile, activeAppId, activeParams, transientKey, transientRoot };
}

async function restoreActiveAppAfterTransition(
  state: PresentationState,
  plan: TransitionPlan,
  currentPath: string,
): Promise<void> {
  if (plan.activeProfile && state.isMobile && state.mobile) {
    await state.mobile.openProfile();
    return;
  }
  if (plan.activeAppId && plan.activeAppId !== 'profile' && !AppRegistry.findByRoute(currentPath)) {
    await openAppWindow(plan.activeAppId, plan.activeParams ? { ...plan.activeParams } : undefined, { history: 'none' });
  }
}

function restoreTransientAfterTransition(state: PresentationState, plan: TransitionPlan): void {
  const restoredWindow = plan.activeProfile
    ? windowStore.get().find(win => win.instanceId === 'shell-profile')
    : windowStore.get().find(win => win.focused && win.appId === plan.activeAppId);
  const restoredMobile = getTopMobileApp();
  const restoredRoot = plan.activeAppId
    ? (restoredWindow?.content ?? restoredMobile?.view.element)
    : (state.desktop?.contentWindow ?? state.mobile?.routerOutlet);
  if (restoredRoot) restoreTransientState(restoredRoot, plan.transientKey);
}

async function performPresentationTransition(
  state: PresentationState,
  event: MediaQueryListEvent,
  requestId: number,
): Promise<void> {
  const currentPath = window.location.pathname;
  const plan = buildTransitionPlan(state, currentPath);
  if (plan.transientRoot) captureTransientState(plan.transientRoot, plan.transientKey);
  /* [317A-5] Pausar la persistencia de sesión durante la transición:
   * unmountPresentation llama a closeAllWindows y NO debe persistir un
   * escritorio vacío que sobrescribiría la sesión previa. */
  state.stopWindowSession?.pause();
  state.stopWindowUrlSync?.pause();
  try {
    unmountPresentation(state);
    mountPresentation(state, event.matches);
    await refreshRoute();
    if (requestId !== state.transitionRequest) {
      discardTransientState(plan.transientKey);
      return;
    }
    /* [317A-5] Al volver a una presentación, restaurar la sesión completa
     * (ventanas desktop o stack móvil que había antes de cambiar). La app
     * activa ya estaba en la sesión y openAppWindow/restore la enfocan
     * sin duplicar; lo visible queda igual a lo que restauraría una recarga. */
    await restoreWindowSession();
    if (requestId !== state.transitionRequest) {
      discardTransientState(plan.transientKey);
      return;
    }
    await restoreActiveAppAfterTransition(state, plan, currentPath);
    if (requestId !== state.transitionRequest) {
      discardTransientState(plan.transientKey);
      return;
    }
    restoreTransientAfterTransition(state, plan);
  } catch (error) {
    discardTransientState(plan.transientKey);
    throw error;
  } finally {
    /* Una transición obsoleta no puede reactivar el sincronizador mientras
     * otra más reciente sigue en cola; así nunca se proyecta '/' de forma
     * transitoria sobre una deep link válida. */
    if (requestId === state.transitionRequest) {
      state.stopWindowUrlSync?.resume();
      state.stopWindowSession?.resume();
    }
  }
}

function handlePresentationChange(state: PresentationState, event: MediaQueryListEvent): void {
  const requestId = ++state.transitionRequest;
  state.transitionQueue = state.transitionQueue
    .then(async () => {
      if (requestId !== state.transitionRequest || event.matches === state.isMobile) {
        /* Si esta era la transición vigente pero ya no requiere cambiar de
         * presentación, libera cualquier pausa dejada por una transición
         * anterior obsoleta. */
        if (requestId === state.transitionRequest) state.stopWindowUrlSync?.resume();
        return;
      }
      await performPresentationTransition(state, event, requestId);
    })
    .catch((error: unknown) => {
      /* La transición no debe romper futuros cambios; deja diagnóstico sin
       * serializar contenido de formularios ni detalles potencialmente sensibles. */
      logger.warn('[presentation] transición cancelada:', error instanceof Error ? error.message : 'error desconocido');
    });
}

async function startPresentationRouting(state: PresentationState): Promise<void> {
  /* [317A-5] restoreWindowSession corre antes de initRouter para evitar
   * duplicados de deep-link. En la primera ruta `/`, el escritorio restaurado
   * es la presentación válida y no debe ser limpiado por la reconciliación. */
  state.stopRouteAdapter = initRouteAppAdapter({ preserveRootOnInit: true });
  state.stopWindowUrlSync = initWindowUrlSync();
  state.stopWindowSession = initWindowSessionPersistence();
  await restoreWindowSession();
  state.stopRouter = initRouter();
}

function bindPresentationMediaQuery(state: PresentationState): void {
  const mediaQuery = window.matchMedia('(max-width: 480px)');
  const listener = (event: MediaQueryListEvent): void => { handlePresentationChange(state, event); };
  mediaQuery.addEventListener('change', listener);
  state.cleanupMediaQuery = () => { mediaQuery.removeEventListener('change', listener); };
}

export function createPresentation(
  columnaDerecha: HTMLElement,
  profile: HTMLElement,
  contenido: HTMLElement,
  initialMobile: boolean,
): PresentationController {
  const state: PresentationState = {
    columnaDerecha,
    profile,
    contenido,
    isMobile: initialMobile,
    desktop: null,
    mobile: null,
    stopKeyboard: undefined,
    transitionRequest: 0,
    transitionQueue: Promise.resolve(),
    stopWindowUrlSync: null,
    stopWindowSession: null,
    stopRouteAdapter: null,
    stopRouter: null,
    cleanupMediaQuery: null,
  };
  return {
    mountInitial: () => { mountPresentation(state, state.isMobile); },
    initRouting: () => startPresentationRouting(state),
    bindMediaQuery: () => { bindPresentationMediaQuery(state); },
    updateContentVisibility: (path, showEntries) => { updateContentVisibility(state, path, showEntries); },
    setProfileVisible: (visible) => { state.desktop?.setProfileVisible(visible); },
    stop: () => {
      state.cleanupMediaQuery?.();
      setMobileOpenHandler(null);
      state.stopRouter?.();
      state.stopRouteAdapter?.();
      state.stopWindowUrlSync?.stop();
      state.stopWindowSession?.stop();
      clearTransientState();
      unmountPresentation(state);
    },
  };
}
