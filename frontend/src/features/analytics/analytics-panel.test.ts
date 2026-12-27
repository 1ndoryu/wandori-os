import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsService } from '../../services';
import { createAnalyticsPanel } from './analytics-panel';

const stats = {
  total_page_views: 12,
  total_clicks: 4,
  total_downloads: 2,
  total_purchases: 1,
  top_articles: [{ id: 'a', title: 'Artículo', views: 8 }],
  recent_events: [{ event_type: 'app', target_type: 'app', created_at: '2026-08-01T00:00:00Z' }],
};

beforeEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('analytics panel', () => {
  it('carga el resumen y permite cambiar a contenido y actividad', async () => {
    vi.spyOn(AnalyticsService, 'getStats').mockResolvedValue(stats);
    const view = createAnalyticsPanel();
    document.body.appendChild(view.element);
    document.body.appendChild(view.actions);
    await Promise.resolve();
    expect(view.element.textContent).toContain('páginas vistas');

    const tabs = view.element.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect([...tabs].map(t => t.textContent)).toEqual(['resumen', 'contenido', 'actividad']);
    tabs[1]?.click();
    expect(view.element.textContent).toContain('artículos más vistos');
    expect(view.element.textContent).toContain('8 vistas');
    tabs[2]?.click();
    expect(view.element.textContent).toContain('actividad reciente');
    expect(view.element.textContent).toContain('app abierta · app');
    view.destroy();
  });

  it('muestra estados vacíos sin inventar datos y quita pestañas viejas', async () => {
    vi.spyOn(AnalyticsService, 'getStats').mockResolvedValue({
      ...stats, top_articles: [], recent_events: [],
    });
    const view = createAnalyticsPanel();
    document.body.appendChild(view.element);
    await Promise.resolve();
    const tabs = view.element.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect(tabs).toHaveLength(3);
    expect(view.element.textContent).not.toContain('fiabilidad');
    tabs[1]?.click();
    expect(view.element.textContent).toContain('No hay artículos con visitas.');
    tabs[2]?.click();
    expect(view.element.textContent).toContain('No hay actividad reciente.');
    view.destroy();
  });

  it('expone el patron ARIA de pestanas y el tabpanel activo', async () => {
    vi.spyOn(AnalyticsService, 'getStats').mockResolvedValue(stats);
    const view = createAnalyticsPanel();
    document.body.appendChild(view.element);
    await Promise.resolve();
    const tabs = [...view.element.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const panel = view.element.querySelector<HTMLElement>('[role="tabpanel"]');
    expect(panel).not.toBeNull();
    expect(panel?.id).toBe('analytics-panel-resumen');
    expect(tabs[0]?.getAttribute('aria-controls')).toBe('analytics-panel-resumen');
    expect(panel?.getAttribute('aria-labelledby')).toBe('analytics-tab-resumen');
    tabs[1]?.click();
    expect(panel?.id).toBe('analytics-panel-contenido');
    view.destroy();
  });

  it('propaga la señal de aborto a la carga de estadísticas', async () => {
    const spy = vi.spyOn(AnalyticsService, 'getStats').mockResolvedValue(stats);
    const controller = new AbortController();
    const view = createAnalyticsPanel(controller.signal);
    expect(spy).toHaveBeenCalledWith(controller.signal);
    controller.abort();
    view.destroy();
  });

  it('la franja de acciones contiene exportar y se habilita al cargar', async () => {
    vi.spyOn(AnalyticsService, 'getStats').mockResolvedValue(stats);
    const view = createAnalyticsPanel();
    const button = view.actions.querySelector<HTMLButtonElement>('button');
    expect(button?.textContent).toContain('exportar');
    expect(view.actions.hidden).toBe(true);
    document.body.appendChild(view.element);
    await Promise.resolve();
    expect(view.actions.hidden).toBe(false);
    expect(button?.disabled).toBe(false);
    view.destroy();
  });
});
