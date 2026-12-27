/* wandori.os — Analytics Service
 * Capa de servicio para analytics y estadísticas.
 * [Auditoría v4 §4.1] — Rompe acoplamiento a api.post en tracker.ts.
 * [018A-34] Analytics comparte el contrato generado y mantiene el consentimiento. */

import { unwrapGeneratedResponse } from '../api/client';
import {
  getAnalyticsStats,
  trackEvents,
} from '../api/generated/settings-handler/settings-handler';
import type { AnalyticsStats } from '../api/types';

export const AnalyticsService = {
  /** Enviar eventos de analytics (batch). */
  async trackEvents(events: Array<{
    event_id?: string;
    event_type: string;
    target_type?: string;
    target_id?: string;
    metadata?: Record<string, unknown>;
  }>): Promise<void> {
    const response = await trackEvents(
      {
        events: events.map((event) => ({
          ...event,
          metadata: event.metadata ?? {},
        })),
      },
      { headers: { 'X-Analytics-Consent': 'granted' } },
    );
    unwrapGeneratedResponse<void>(response, [204]);
  },

  /** Obtener estadísticas (admin); admite señal para cancelar al cerrar la vista. */
  async getStats(signal?: AbortSignal): Promise<AnalyticsStats> {
    const response = await getAnalyticsStats(signal ? { signal } : undefined);
    return unwrapGeneratedResponse<AnalyticsStats>(response, [200]);
  },
};
