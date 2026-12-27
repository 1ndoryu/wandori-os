/* wandori.os — Article Editor App
 * Programa editorial de artículos/About.
 * No crea ventanas ni chrome; devuelve solo contenido para AppRegistry.
 * [297A-14] El editor sale del monolito Admin y recibe articleId interno por params.
 * [297A-14] La ventana monta loading inmediatamente y luego hidrata Tiptap.
 * [297A-14 F5] UI (toolbar/portada), tipos y autosave viven en módulos propios;
 * este archivo solo orquesta el lifecycle. Autosave: borrador automático
 * (create→update idempotente) sin tocar el estado editorial. */

import { ArticleService } from '../../../../services';
import { createInput } from '../../../../components/ui/input';
import { createTextarea } from '../../../../components/ui/textarea';
import { createSelect } from '../../../../components/ui/select';
import { createEl } from '../../../../utils/dom';
import { createVacio } from '../../../../components/ui/empty-state';
import { crearPanelVst } from '../../../../components/ui/panel-vst';
import { safeClick, safeRun } from '../../../../utils/safe-async';
import { showToast } from '../../../../components/ui/toast';
import { tryCatch } from '../../../../utils/result';
import { publishArticleEditorSaved } from '../../../runtime/events/article-editor-events';
import type { MountedView, RenderContext } from '../../../../core/lifecycle';
import type { Article } from '../../../../api/types';
import { createToolbar, createCoverField } from './article-editor-ui';
import { createArticleAutosave, type ArticleDraftPayload } from './article-editor-autosave';
import type { EditorInstance } from './article-editor-types';

interface ArticleEditorState {
  title: string;
  excerpt: string;
  status: 'draft' | 'published';
  isPinned: boolean;
  currentArticleId?: string;
  editor: EditorInstance | null;
  autosave: ReturnType<typeof createArticleAutosave> | null;
  autosaveCleanup?: () => void;
  updateSaveLabel: () => void;
}

async function loadArticle(ctx: RenderContext): Promise<Article | undefined> {
  const articleId = ctx.params?.articleId;
  if (!articleId) return undefined;
  const result = await tryCatch(ArticleService.getById(articleId));
  if (!result.ok) throw new Error('No se pudo cargar el artículo');
  return result.value;
}

async function loadArticleBundle(ctx: RenderContext) {
  const article = await loadArticle(ctx);
  const [{ Editor }, StarterKitModule, ImageModule] = await Promise.all([
    import('@tiptap/core'),
    import('@tiptap/starter-kit'),
    import('@tiptap/extension-image'),
  ]);
  return { article, Editor, StarterKitModule, ImageModule };
}

function createArticleFields(
  state: ArticleEditorState,
  scheduleAutosave: () => void,
): {
  titleInput: HTMLElement;
  excerptInput: HTMLElement;
  statusSelect: HTMLElement;
  pinButton: HTMLButtonElement;
} {
  const titleInput = createInput({
    label: 'titulo',
    placeholder: 'Título del artículo',
    value: state.title,
    onInput: value => { state.title = value; scheduleAutosave(); },
  });
  const excerptInput = createTextarea({
    label: 'extracto',
    placeholder: 'Resumen breve del artículo',
    value: state.excerpt,
    rows: 3,
    onInput: value => { state.excerpt = value; scheduleAutosave(); },
  });
  const statusSelect = createSelect({
    label: 'estado',
    options: [
      { value: 'draft', label: 'borrador' },
      { value: 'published', label: 'publicado' },
    ],
    value: state.status,
    onChange: value => { state.status = value as 'draft' | 'published'; },
  });
  const pinButton = createEl('button', {
    type: 'button',
    className: 'boton',
    textContent: state.isPinned ? 'fijado ✓' : 'fijar articulo',
  });
  pinButton.addEventListener('click', () => {
    state.isPinned = !state.isPinned;
    pinButton.textContent = state.isPinned ? 'fijado ✓' : 'fijar articulo';
  });
  return { titleInput, excerptInput, statusSelect, pinButton };
}

async function saveArticleAction(
  state: ArticleEditorState,
  cover: ReturnType<typeof createCoverField>,
  isActive: () => boolean,
): Promise<void> {
  if (!isActive() || !state.title.trim() || !state.editor) {
    if (isActive() && !state.title.trim()) showToast('el titulo es obligatorio');
    return;
  }
  state.autosave?.cancel();
  const editor = state.editor;
  const payload = {
    title: state.title,
    excerpt: state.excerpt,
    content: editor.getJSON() as Record<string, unknown>,
    cover_image: cover.getValue(),
    status: state.status,
    is_pinned: state.isPinned,
  };
  const request = state.currentArticleId
    ? ArticleService.update(state.currentArticleId, payload)
    : ArticleService.create(payload);
  const result = await safeRun(request, 'error al guardar');
  if (!isActive() || !result.ok) return;
  const operation = state.currentArticleId ? 'updated' : 'created';
  state.currentArticleId = result.value.id;
  state.updateSaveLabel();
  publishArticleEditorSaved({ articleId: state.currentArticleId, operation });
  showToast(operation === 'updated' ? 'articulo actualizado' : 'articulo creado');
}

function createAutosaveForArticle(
  state: ArticleEditorState,
  editor: EditorInstance,
  cover: ReturnType<typeof createCoverField>,
  isActive: () => boolean,
): void {
  state.autosave = createArticleAutosave({
    getArticleId: () => state.currentArticleId,
    setArticleId: (id) => {
      state.currentArticleId = id;
      state.updateSaveLabel();
    },
    getPayload: (): ArticleDraftPayload => ({
      title: state.title,
      excerpt: state.excerpt,
      content: editor ? editor.getJSON() as Record<string, unknown> : { type: 'doc' },
      cover_image: cover.getValue(),
    }),
    isActive,
  });
  const onEditorUpdate = (): void => state.autosave?.schedule();
  editor.on?.('update', onEditorUpdate);
  state.autosaveCleanup = () => {
    state.editor?.off?.('update', onEditorUpdate);
    state.autosave?.destroy();
  };
}

async function hydrateArticleEditor(
  ctx: RenderContext,
  container: HTMLElement,
  actionsBar: HTMLElement,
  state: ArticleEditorState,
  isActive: () => boolean,
): Promise<void> {
  try {
    const { article, Editor, StarterKitModule, ImageModule } = await loadArticleBundle(ctx);
    if (!isActive()) return;
    state.title = article?.title || '';
    state.excerpt = article?.excerpt || '';
    state.status = (article?.status as 'draft' | 'published') || 'draft';
    state.isPinned = article?.is_pinned || false;
    state.currentArticleId = article?.id;
    const scheduleAutosave = (): void => state.autosave?.schedule();
    const fields = createArticleFields(state, scheduleAutosave);
    const editorContainer = createEl('div', {
      className: 'article-editor__content',
      ariaLabel: 'Contenido del artículo',
    });
    const cover = createCoverField(article?.cover_image || '', isActive, () => scheduleAutosave());
    const StarterKit = StarterKitModule.default;
    const Image = ImageModule.default;
    state.editor = new Editor({
      element: editorContainer,
      extensions: [StarterKit, Image.configure({ inline: false })],
      content: article?.content || { type: 'doc', content: [{ type: 'paragraph' }] },
    }) as EditorInstance;
    const editor = state.editor;
    createAutosaveForArticle(state, editor, cover, isActive);
    const toolbar = createToolbar(editor, () => state.currentArticleId, isActive);
    /* [018A-1 F2] En la franja el botón es compacto (receta .boton OS), no
     * boton-grande: el tamaño lo gobierna el chrome, no el contenido. */
    const saveButton = createEl('button', {
      type: 'button',
      className: 'boton',
      textContent: state.currentArticleId ? 'guardar' : 'crear',
    });
    state.updateSaveLabel = () => {
      saveButton.textContent = state.currentArticleId ? 'guardar' : 'crear';
    };
    saveButton.addEventListener('click', safeClick(() => saveArticleAction(state, cover, isActive)));
    container.textContent = '';
    container.append(fields.titleInput, fields.excerptInput, cover.element,
      toolbar, editorContainer, fields.statusSelect);
    actionsBar.textContent = '';
    actionsBar.append(fields.pinButton, saveButton);
    actionsBar.hidden = false;
  } catch {
    if (!isActive()) return;
    state.autosaveCleanup?.();
    state.autosaveCleanup = undefined;
    state.editor?.destroy();
    state.editor = null;
    container.textContent = '';
    container.appendChild(createVacio('error al cargar el editor'));
    actionsBar.hidden = true;
    actionsBar.textContent = '';
  }
}

/**
 * Renderizar el editor para una instancia nueva o un artículo existente.
 * El contrato es síncrono para que WindowManager publique la ventana sin
 * esperar red ni chunks; la hidratación vive dentro del lifecycle de la app.
 */
export function renderArticleEditor(ctx: RenderContext): MountedView {
  const panel = crearPanelVst({ ancho: 'ancho', className: 'article-editor' });
  const container = panel.contenido;
  container.appendChild(panel.cargando('cargando editor...'));
  /* [018A-1 F2] Franja de acciones inferior (chrome de la ventana): se crea
   * síncrona para que el shell la coloque debajo del body antes de que
   * termine la hidratación; hydrate la rellena (fijar + crear/guardar) y la
   * oculta mientras carga o si falla. El body absorbe su scroll. */
  const actionsBar = createEl('div', { className: 'desktop-window__actions' });
  actionsBar.hidden = true;
  let disposed = false;
  const state: ArticleEditorState = {
    title: '', excerpt: '', status: 'draft', isPinned: false, editor: null, autosave: null,
    updateSaveLabel: () => {},
  };
  const isActive = (): boolean => !disposed && !ctx.signal.aborted;
  const destroyEditor = (): void => {
    state.editor?.destroy();
    state.editor = null;
  };
  void hydrateArticleEditor(ctx, container, actionsBar, state, isActive);
  const abortHandler = (): void => {
    disposed = true;
    state.autosaveCleanup?.();
    state.autosaveCleanup = undefined;
    destroyEditor();
  };
  ctx.signal.addEventListener('abort', abortHandler, { once: true });
  return {
    element: panel.root,
    actions: actionsBar,
    destroy: () => {
      disposed = true;
      ctx.signal.removeEventListener('abort', abortHandler);
      state.autosaveCleanup?.();
      state.autosaveCleanup = undefined;
      destroyEditor();
    },
  };
}
