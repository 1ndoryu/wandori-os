/* Inicializa el router, layout y presentación de la aplicación. */

import { onNavigate } from '../router';
import { createSidebar } from '../components/layout/sidebar';
import { createProfile } from '../components/layout/profile';
import { initResourceTypeRegistry } from '../features/runtime/resource-type-registry';
import { setActorCategory } from '../features/analytics/dispatcher';
import { initTracking, trackPageView } from '../features/analytics/tracker';
import { initPageMeta } from '../features/seo/page-meta';
import { createAnalyticsConsentBanner } from '../features/analytics/consent-banner';
import { authStore, showProfile, showSidebar, siteConfig } from '../store';
import { createEl } from '../utils/dom';
import { getPresentationMode } from '../utils/viewport';
import { registerAppRoutes } from './routes';
import { initRuntimeSyncs } from './syncs';
import { initializeSessionAndSettings } from './startup';
import { createPresentation } from './presentation';

registerAppRoutes();

export async function initApp(): Promise<void> {
  const stopSyncs = initRuntimeSyncs();
  const app = document.getElementById('app');
  if (!app) return;
  const initialMobile = getPresentationMode() === 'mobile';
  await initializeSessionAndSettings();
  /* Limpiar */
  app.innerHTML = '';
  /* Sidebar — menu + entradas */
  const sidebar = createSidebar();
  app.appendChild(sidebar);
  /* [297A-12] El concepto móvil arranca en launcher. La preferencia definitiva
   * y la transición entre modos pertenecen a MobileAppStack, tras aprobación. */
  if (initialMobile) showSidebar.set(false, 'init');
  /* [Plan §2.2] navigation.toggleExternalNav: toggle sidebar */
  showSidebar.subscribe(visible => {
    sidebar.classList.toggle('oculto', !visible);
    app.classList.toggle('sin-barra', !visible);
  });
  /* Columna derecha: superficie exclusiva del escritorio */
  const columnaDerecha = createEl('div', { className: 'columna-derecha' });
  /* Registrar asociaciones antes de pintar el launcher: el primer render ya
   * debe resolver iconos y apps de recursos sin depender del orden de listeners. */
  initResourceTypeRegistry();
  /* Perfil y outlet conservan sus contratos; el shell solo cambia su presentación. */
  const profile = createProfile();
  const contenido = createEl('main', { className: 'contenido-principal' });
  const presentation = createPresentation(columnaDerecha, profile, contenido, initialMobile);
  presentation.mountInitial();
  app.appendChild(columnaDerecha);
  /* [018A-12] El consentimiento es una superficie global, no una app. La
   * decisión se toma antes de permitir que tracker.ts envíe métricas. */
  const analyticsConsentBanner = createAnalyticsConsentBanner();
  columnaDerecha.appendChild(analyticsConsentBanner.element);
  /* [Plan §9.1] Actualizar actor category al cambiar auth durante la sesión */
  authStore.subscribe(state => {
    setActorCategory(state.capability === 'public' ? 'anonymous' : state.capability);
  });
  /* Control de visibilidad del profile: se oculta al ver un artículo y usa
   * setProfileVisible para mantener la taskbar sincronizada. */
  showProfile.subscribe(visible => {
    presentation.setProfileVisible(visible);
    if (visible) columnaDerecha.classList.remove('columna-derecha--sin-profile');
    else columnaDerecha.classList.add('columna-derecha--sin-profile');
  });
  const updateContenidoVisibility = (): void => {
    presentation.updateContentVisibility(window.location.pathname, siteConfig.get().showEntriesOnHome);
  };
  siteConfig.subscribe(() => updateContenidoVisibility());
  updateContenidoVisibility();
  onNavigate(path => {
    trackPageView(path);
    updateContenidoVisibility();
  });
  /* Tracking de page views — cleanup almacenado para posible teardown */
  const stopTracking = initTracking();
  /* [297A-17] Meta por ruta pública (login, verify-email, escritorio, 404).
   * Se registra antes de initRouter para cubrir la primera navegación. */
  const stopPageMeta = initPageMeta();
  await presentation.initRouting();
  /* [297A-12] El launcher móvil vive solo en ≤480px; tablet (481–1023)
   * conserva el escritorio, así que el límite del matchMedia es 480. */
  presentation.bindMediaQuery();
  let cleanedUp = false;
  const cleanup = (): void => {
    if (cleanedUp) return;
    cleanedUp = true;
    stopTracking();
    stopPageMeta();
    stopSyncs();
    presentation.stop();
    analyticsConsentBanner.destroy();
  };
  (window as Window & { __wandoriusCleanup?: () => void }).__wandoriusCleanup = cleanup;
}
