/* Contrato VST de las ventanas de edicion y biblioteca:
 * panel centrado (crearPanelVst), acciones en su franja y formularios con
 * etiquetas asociadas. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectService, MediaService } from '../../../services';
import { renderProjectEditor } from './project-editor/project-editor';
import { createMediaLibraryPreview } from './media-library/media-library';

vi.mock('../../../services', () => ({
  ProjectService: { getById: vi.fn(), create: vi.fn(), update: vi.fn() },
  MediaService: { listAdmin: vi.fn(), listTrashed: vi.fn(), upload: vi.fn(), delete: vi.fn(), restore: vi.fn() },
  ArticleService: {},
  ProductService: {},
  SettingsService: {},
}));

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  document.body.replaceChildren();
  vi.clearAllMocks();
  vi.mocked(MediaService.listAdmin).mockResolvedValue([]);
  vi.mocked(MediaService.listTrashed).mockResolvedValue([]);
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('ventanas VST de edicion y biblioteca', () => {
  it('el editor de proyectos usa el panel VST y etiquetas asociadas', async () => {
    vi.mocked(ProjectService.getById).mockResolvedValue({
      id: 'p1', title: 'Proyecto', description: 'desc', url: '', cover_image: null,
      sort_order: 1, is_visible: true,
    } as never);
    const controller = new AbortController();
    const view = renderProjectEditor({ signal: controller.signal, params: { projectId: 'p1' } });
    document.body.append(view.element, view.actions!);

    expect(view.element.classList.contains('vst-panel')).toBe(true);
    expect(view.element.classList.contains('vst-panel--ancho')).toBe(true);
    await flush();

    const action = view.actions?.querySelector('button');
    expect(view.actions?.hidden).toBe(false);
    expect(action?.textContent).toBe('guardar');

    for (const label of view.element.querySelectorAll<HTMLLabelElement>('label.campo-etiqueta')) {
      expect(label.getAttribute('for')).toBeTruthy();
      expect(view.element.querySelector('#' + label.getAttribute('for'))).not.toBeNull();
    }
    const cover = view.element.querySelector('.cover-field');
    expect(cover?.getAttribute('role')).toBe('group');
    expect(cover?.getAttribute('aria-labelledby')).toBe(cover?.querySelector('.campo-etiqueta')?.id);
    view.destroy?.();
    controller.abort();
  });

  it('la biblioteca de media usa el panel VST y conserva sus acciones', async () => {
    const controller = new AbortController();
    const view = createMediaLibraryPreview({ signal: controller.signal });
    expect(view.element.classList.contains('vst-panel')).toBe(true);
    expect(view.element.classList.contains('media-library')).toBe(true);
    await flush();
    expect(view.element.querySelector('.media-library__grid')).not.toBeNull();
    expect(view.actions?.querySelector('button')?.textContent).toContain('subir archivo');
    view.destroy();
    controller.abort();
  });
});
