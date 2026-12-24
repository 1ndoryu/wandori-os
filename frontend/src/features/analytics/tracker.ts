/* wandori.os — Event Tracker
 * Mide cada interacción del usuario: pageviews, clicks, copias, descargas.
 * Envía eventos al backend de forma asíncrona sin bloquear la UI. */

import { tryCatch } from '../../utils/result';
import { logger } from '../../services/support/logger';
import { AnalyticsService } from '../../services/analytics.service';
import type { AnalyticsEvent } from '../../api/types';
import { canTrackAnalytics } from './consent-store';

const BATCH_SIZE = 10;
const FLUSH_INTERVAL = 5000; /* 5 segundos */
/* Tope de cola y reintentos acotados con backoff (sin crecimiento infinito). */
const MAX_COLA = 200;
const MAX_REINTENTOS = 3;
let reintentos = 0;

let eventQueue: AnalyticsEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushInFlight: Promise<void> | null = null;

/* [ANLT-2026-11-22] target_id en BD/API es UUID: un valor no-UUID (slug de
 * app, path...) hace 422 y el lote se reencola para siempre. Defensa central:
 * cualquier target_id que no sea UUID se degrada a metadata.targetKey. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function sanitizarTargetId(event: AnalyticsEvent): AnalyticsEvent {
  if (!event.target_id || UUID_RE.test(event.target_id)) return event;
  const { target_id, ...resto } = event;
  return { ...resto, metadata: { ...event.metadata, targetKey: target_id } };
}

/* Registrar un evento */
export function track(event: AnalyticsEvent): void {
  if (!canTrackAnalytics()) return;

  const limpio = sanitizarTargetId(event);
  eventQueue.push({
    ...limpio,
    event_id: crypto.randomUUID(),
    metadata: {
      ...limpio.metadata,
      timestamp: Date.now(),
      path: window.location.pathname,
    },
  });
  if (eventQueue.length > MAX_COLA) {
    eventQueue.splice(0, eventQueue.length - MAX_COLA);
  }

  /* Flush si acumula suficientes eventos */
  if (eventQueue.length >= BATCH_SIZE) {
    flush();
  }

  /* Programar flush por tiempo */
  if (!flushTimer) {
    flushTimer = setTimeout(flush, FLUSH_INTERVAL);
  }
}

/* Enviar eventos acumulados al backend */
async function flush(): Promise<void> {
  if (flushInFlight) return flushInFlight;
  flushInFlight = flushBatch();
  try {
    await flushInFlight;
  } finally {
    flushInFlight = null;
  }
}

async function flushBatch(): Promise<void> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }

  if (eventQueue.length === 0) return;

  const events = [...eventQueue];
  eventQueue = [];

  const result = await tryCatch(AnalyticsService.trackEvents(events));
  if (!result.ok) {
    /* Analytics nunca bloquea la UI: reintentos acotados con backoff+jitter
     * y descarte tras N intentos (la cola nunca crece sin límite). */
    logger.warn('[analytics] batch failed', result.error);
    reintentos += 1;
    if (reintentos <= MAX_REINTENTOS) {
      eventQueue = [...events, ...eventQueue].slice(-MAX_COLA);
      const espera = 1000 * 2 ** reintentos + Math.floor(Math.random() * 500);
      flushTimer = setTimeout(() => { void flush(); }, espera);
    } else {
      logger.warn('[analytics] batch descartado tras reintentos');
      reintentos = 0;
    }
  } else {
    reintentos = 0;
  }
}

/* === Helpers de tracking === */

/* Page view — target_id es UUID, no path. El path va en metadata. */
export function trackPageView(page: string): void {
  track({ event_type: 'page_view', target_type: 'page', metadata: { page } });
}

/* Click en artículo */
export function trackArticleClick(articleId: string): void {
  track({ event_type: 'click', target_type: 'article', target_id: articleId });
}

/* Click en link externo */
export function trackLinkClick(url: string): void {
  track({ event_type: 'click', target_type: 'link', metadata: { url } });
}

/* Copia de texto */
export function trackCopy(context: string): void {
  track({ event_type: 'copy', target_type: 'text', metadata: { context } });
}

/* Descarga de imagen */
export function trackImageDownload(imagePath: string): void {
  track({ event_type: 'download', target_type: 'image', metadata: { path: imagePath } });
}

/* Compra */
export function trackPurchase(productId: string): void {
  track({ event_type: 'purchase', target_type: 'product', target_id: productId });
}

/* [297A-16] Errores globales sanitizados: se mide la categoría, nunca el
 * mensaje/stack (pueden contener rutas, URLs o datos del usuario). */
function onGlobalError(): void {
  track({ event_type: 'error', target_type: 'runtime', metadata: { kind: 'uncaught' } });
}
function onUnhandledRejection(): void {
  track({ event_type: 'error', target_type: 'runtime', metadata: { kind: 'rejection' } });
}

/* Inicializar tracking automático de page views. Retorna cleanup function.
 * [Auditoría v4 §4.3] Eventos globales ahora removibles. */
export function initTracking(): () => void {
  function onCopy(): void { trackCopy(window.location.pathname); }
  function onExternalClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const anchor = target.closest('a');
    if (anchor && anchor.origin !== window.location.origin) {
      trackLinkClick(anchor.href);
    }
  }
  function onBeforeUnload(): void { void flush(); }
  /* sendBeacon en pagehide: la peticion sobrevive a la salida de pagina. */
  function onPageHide(): void {
    if (eventQueue.length === 0) return;
    const blob = new Blob([JSON.stringify({ events: [...eventQueue] })], { type: 'application/json' });
    if (navigator.sendBeacon('/api/analytics/events?via=beacon', blob)) {
      eventQueue = [];
    }
  }

  document.addEventListener('copy', onCopy);
  document.addEventListener('click', onExternalClick);
  window.addEventListener('error', onGlobalError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);
  window.addEventListener('beforeunload', onBeforeUnload);
  window.addEventListener('pagehide', onPageHide);

  return () => {
    document.removeEventListener('copy', onCopy);
    document.removeEventListener('click', onExternalClick);
    window.removeEventListener('error', onGlobalError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
    window.removeEventListener('beforeunload', onBeforeUnload);
    window.removeEventListener('pagehide', onPageHide);
  };
}
