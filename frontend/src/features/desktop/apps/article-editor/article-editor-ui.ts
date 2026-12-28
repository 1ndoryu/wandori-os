/* sentinel-disable-file mixed-barrel-logic
 * [por que] El re-export de createCoverField es API publica del editor
 * (article-editor.ts lo importa desde aqui); mezclar re-export con la UI
 * del modulo es intencional y documentado.
 */
/* sentinel-disable-file html-sin-origen-declarado
 * [249A-2] Productor declarado: los insertContent de audio/video interpolan
 * SOLO la URL devuelta por pickAndUpload (storage propio) y pasan por
 * urlSeguraParaMedia() (solo http/https, sin comillas/<>`/espacios) antes
 * de interpolar. La allowlist no llega por el path del gate, asi que el
 * waiver file-level es la via sancionada por la propia regla.
 */
/* wandori.os — Article Editor UI
 * Toolbar de formato y campo de portada del editor de artículos.
 * [297A-14 F5] Extraídos de article-editor.ts (SRP + límite 300 líneas).
 * Pura UI: recibe el editor y callbacks; no hace I/O directo salvo subir
 * multimedia (pickAndUpload) con guarda de actividad. */

import { createEl } from '../../../../utils/dom';
import { createInput } from '../../../../components/ui/input';
import { createTextarea } from '../../../../components/ui/textarea';
import { createSelect } from '../../../../components/ui/select';
import { pickAndUpload } from '../../../../utils/upload';
import { safeRun } from '../../../../utils/safe-async';
import type { EditorInstance } from './article-editor-types';
/* [317A-3] La toolbar usa iconos Lucide de 1px (receta .boton-icono) con
 * nombre accesible por aria-label, en lugar de texto. */
import { Bold, Italic, Code, Heading2, Heading3, List, ListOrdered, Quote, SeparatorHorizontal, Image, AudioLines, Video, type IconNode } from 'lucide';
import { crearIcono as createElement } from '../../../../components/ui/icons/crear-icono';

/** [249A-2] Valida una URL de media antes de interpolarla en HTML para
 * insertContent: solo http/https y sin caracteres que rompan el atributo
 * src (`"`, `<`, `>`, backtick, espacios). La URL viene del storage propio
 * (pickAndUpload), pero la defensa no confia en el origen. */
export function urlSeguraParaMedia(url: string): string | null {
  if (!/^(https?:\/\/)/i.test(url)) return null;
  if (/["<>'`\\\s]/.test(url)) return null;
  return url;
}

function uploadMediaForEditor(
  editor: EditorInstance,
  getArticleId: () => string | undefined,
  isActive: () => boolean,
  kind: 'image' | 'audio' | 'video',
): void {
  if (kind === 'image') {
    void safeRun(pickAndUpload('image/*', getArticleId()), 'error al subir imagen').then(result => {
      if (isActive() && result.ok && result.value) {
        editor.chain().focus().setImage({ src: result.value.url }).run();
      }
    }).catch((error: unknown) => { console.error('[editor] no se pudo insertar la imagen', error); });
    return;
  }
  const mime = kind === 'audio' ? 'audio/*' : 'video/*';
  const extra = kind === 'video' ? ' style="width:100%"' : '';
  void safeRun(pickAndUpload(mime, getArticleId()), `error al subir ${kind}`).then(result => {
    if (!isActive() || !result.ok || !result.value) return;
    const src = urlSeguraParaMedia(result.value.url);
    if (src) editor.chain().focus().insertContent(`<${kind} controls src="${src}"${extra}></${kind}>`).run();
  }).catch((error: unknown) => { console.error(`[editor] no se pudo insertar el ${kind}`, error); });
}

/** Barra de formato del editor (negrita, listas, media, etc.). */
export function createToolbar(
  editor: EditorInstance,
  getArticleId: () => string | undefined,
  isActive: () => boolean,
): HTMLElement {
  const toolbar = createEl('div', {
    /* [317A-4] gap-md (16px) en vez de gap-sm (8px): los botones de solo icono
     * de la toolbar no llevan borde y necesitan más aire entre sí. */
    className: 'article-editor__toolbar flex-fila flex-wrap',
    ariaLabel: 'Herramientas de edición',
  });
  /* [317A-3] Botones con icono Lucide: label = nombre accesible (aria-label/title),
   * icon = nodo Lucide 1px renderizado con createElement(). La receta .boton-icono
   * viene de components.css (caja + SVG con trazo del sistema). */
  const buttons: Array<{ label: string; icon: IconNode; action: () => void }> = [
    { label: 'negrita', icon: Bold, action: () => { editor.chain().focus().toggleBold().run(); } },
    { label: 'italica', icon: Italic, action: () => { editor.chain().focus().toggleItalic().run(); } },
    { label: 'codigo', icon: Code, action: () => { editor.chain().focus().toggleCode().run(); } },
    { label: 'h2', icon: Heading2, action: () => { editor.chain().focus().toggleHeading({ level: 2 }).run(); } },
    { label: 'h3', icon: Heading3, action: () => { editor.chain().focus().toggleHeading({ level: 3 }).run(); } },
    { label: 'lista', icon: List, action: () => { editor.chain().focus().toggleBulletList().run(); } },
    { label: 'lista ordenada', icon: ListOrdered, action: () => { editor.chain().focus().toggleOrderedList().run(); } },
    { label: 'cita', icon: Quote, action: () => { editor.chain().focus().toggleBlockquote().run(); } },
    { label: 'linea', icon: SeparatorHorizontal, action: () => { editor.chain().focus().setHorizontalRule().run(); } },
    { label: 'imagen', icon: Image, action: () => { uploadMediaForEditor(editor, getArticleId, isActive, 'image'); } },
    { label: 'audio', icon: AudioLines, action: () => { uploadMediaForEditor(editor, getArticleId, isActive, 'audio'); } },
    { label: 'video', icon: Video, action: () => { uploadMediaForEditor(editor, getArticleId, isActive, 'video'); } },
  ];

  for (const button of buttons) {
    const element = createEl('button', {
      type: 'button',
      className: 'boton-icono',
      ariaLabel: button.label,
      title: button.label,
    }, createElement(button.icon));
    element.addEventListener('click', button.action);
    toolbar.appendChild(element);
  }
  return toolbar;
}

/* [V71] Campos del formulario (titulo, extracto, estado, fijar) movidos desde
 * article-editor.ts para bajar su fan-out de imports relativos (16 -> 13).
 * Recibe un estado estructural: ArticleEditorState es asignable sin acoplar. */
export function createArticleFields(
  state: { title: string; excerpt: string; status: 'draft' | 'published'; isPinned: boolean },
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

/* [018A-85] El campo de portada ahora vive en components/ui/cover-field.ts
 * (compartido con el editor de proyectos). Se re-exporta aquí para no romper
 * los imports existentes de article-editor.ts. */
export { createCoverField } from '../../../../components/ui/cover-field';
