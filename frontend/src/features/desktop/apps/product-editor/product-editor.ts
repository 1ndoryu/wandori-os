/* wandori.os — Product Editor App
 * Programa editorial de productos (Fase 3, vertical de comercio admin).
 * Solo devuelve contenido; el shell crea la ventana y el chrome.
 * [297A-14] Nace inactivo/private por defecto; editorial es independiente. */

import { ProductService } from '../../../../services';
import { createInput } from '../../../../components/ui/input';
import { createTextarea } from '../../../../components/ui/textarea';
import { createSelect } from '../../../../components/ui/select';
import { createEl } from '../../../../utils/dom';
import { createVacio } from '../../../../components/ui/empty-state';
import { crearPanelVst } from '../../../../components/ui/panel-vst';
import { safeClick, safeRun } from '../../../../utils/safe-async';
import { showToast } from '../../../../components/ui/toast';
import { tryCatch } from '../../../../utils/result';
import { publishProductEditorSaved } from '../../../runtime/events/product-editor-events';
import { createProductAutosave, type ProductDraftPayload } from './product-editor-autosave';
import type { MountedView, RenderContext } from '../../../../core/lifecycle';
import type { Product } from '../../../../api/types';

interface ProductEditorState {
  name: string;
  description: string;
  priceCents: number;
  currency: string;
  isActiveState: boolean;
  currentProductId?: string;
  autosave: ReturnType<typeof createProductAutosave> | null;
  autosaveCleanup?: () => void;
  updateSaveLabel: () => void;
}

async function loadProduct(ctx: RenderContext): Promise<Product | undefined> {
  const productId = ctx.params?.productId;
  if (!productId) return undefined;
  const result = await tryCatch(ProductService.getById(productId, { signal: ctx.signal }));
  if (!result.ok) throw new Error('No se pudo cargar el producto');
  return result.value;
}

function createProductFields(state: ProductEditorState, scheduleAutosave: () => void): HTMLElement[] {
  const nameInput = createInput({
    label: 'nombre',
    placeholder: 'Nombre del producto',
    value: state.name,
    onInput: value => { state.name = value; scheduleAutosave(); },
  });
  const descriptionInput = createTextarea({
    label: 'descripcion',
    placeholder: 'Descripción del producto',
    value: state.description,
    rows: 3,
    onInput: value => { state.description = value; scheduleAutosave(); },
  });
  const priceInput = createInput({
    label: 'precio (centavos)',
    type: 'number',
    value: String(state.priceCents),
    onInput: value => {
      const parsed = Number.parseInt(value, 10);
      state.priceCents = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      scheduleAutosave();
    },
  });
  const currencyInput = createInput({
    label: 'moneda (ISO 4217)',
    placeholder: 'USD',
    value: state.currency,
    onInput: value => { state.currency = value.toUpperCase(); scheduleAutosave(); },
  });
  const activeSelect = createSelect({
    label: 'estado',
    options: [
      { value: 'inactive', label: 'inactivo (oculto)' },
      { value: 'active', label: 'activo (a la venta)' },
    ],
    value: state.isActiveState ? 'active' : 'inactive',
    onChange: value => { state.isActiveState = value === 'active'; },
  });
  return [nameInput, descriptionInput, priceInput, currencyInput, activeSelect];
}

async function saveProductAction(state: ProductEditorState, isActive: () => boolean): Promise<void> {
  if (!isActive()) return;
  if (!state.name.trim()) {
    showToast('el nombre es obligatorio');
    return;
  }
  if (state.priceCents <= 0) {
    showToast('el precio debe ser mayor que cero');
    return;
  }
  state.autosave?.cancel();
  const productData = {
    name: state.name.trim(),
    description: state.description,
    price_cents: state.priceCents,
    currency: state.currency || 'USD',
    is_active: state.isActiveState,
  };
  const request = state.currentProductId
    ? ProductService.update(state.currentProductId, productData)
    : ProductService.create(productData);
  const result = await safeRun(request, 'error al guardar producto');
  if (!isActive() || !result.ok) return;
  const operation = state.currentProductId ? 'updated' : 'created';
  state.currentProductId = result.value.id;
  state.updateSaveLabel();
  publishProductEditorSaved({ productId: state.currentProductId, operation });
  showToast(operation === 'updated' ? 'producto actualizado' : 'producto creado');
}

function createAutosaveForProduct(state: ProductEditorState, isActive: () => boolean): void {
  /* Autosave: guarda el contenido (nombre/descripción/precio/moneda);
   * `is_active` (venta) solo cambia con el guardado manual explícito y
   * la validación de precio/moneda es del backend. */
  state.autosave = createProductAutosave({
    getProductId: () => state.currentProductId,
    setProductId: (id) => {
      state.currentProductId = id;
      state.updateSaveLabel();
    },
    getPayload: (): ProductDraftPayload => ({
      name: state.name,
      description: state.description,
      priceCents: state.priceCents,
      currency: state.currency,
    }),
    isActive,
  });
  state.autosaveCleanup = () => { state.autosave?.destroy(); };
}

async function hydrateProductEditor(
  ctx: RenderContext,
  container: HTMLElement,
  actionsBar: HTMLElement,
  state: ProductEditorState,
  isActive: () => boolean,
): Promise<void> {
  try {
    const product = await loadProduct(ctx);
    if (!isActive()) return;
    state.name = product?.name || '';
    state.description = product?.description || '';
    state.priceCents = product?.price_cents ?? 0;
    state.currency = product?.currency || 'USD';
    state.isActiveState = product?.is_active ?? false;
    state.currentProductId = product?.id;
    const scheduleAutosave = (): void => state.autosave?.schedule();
    const fields = createProductFields(state, scheduleAutosave);
    const saveButton = createEl('button', {
      type: 'button',
      className: 'boton',
      textContent: state.currentProductId ? 'guardar' : 'crear',
    });
    state.updateSaveLabel = () => {
      saveButton.textContent = state.currentProductId ? 'guardar' : 'crear';
    };
    createAutosaveForProduct(state, isActive);
    saveButton.addEventListener('click', safeClick(() => saveProductAction(state, isActive)));
    container.textContent = '';
    container.append(...fields);
    /* [018A-1 F2] La acción primaria vive en la franja inferior. */
    actionsBar.textContent = '';
    actionsBar.append(saveButton);
    actionsBar.hidden = false;
  } catch {
    if (!isActive()) return;
    state.autosaveCleanup?.();
    state.autosaveCleanup = undefined;
    container.textContent = '';
    container.appendChild(createVacio('error al cargar el editor de productos'));
    actionsBar.hidden = true;
    actionsBar.textContent = '';
  }
}

/** Renderiza un editor de producto nuevo o existente como vista del OS. */
export function renderProductEditor(ctx: RenderContext): MountedView {
  const panel = crearPanelVst({ ancho: 'ancho', className: 'product-editor' });
  const container = panel.contenido;
  container.appendChild(panel.cargando('cargando editor...'));
  /* [018A-1 F2] Franja de acciones inferior (chrome): síncrona para que el
   * shell la coloque; hydrate la rellena (crear/guardar) y la oculta mientras
   * carga o si falla. El body absorbe su scroll y la franja queda fija. */
  const actionsBar = createEl('div', { className: 'desktop-window__actions' });
  actionsBar.hidden = true;
  let disposed = false;
  const state: ProductEditorState = {
    name: '', description: '', priceCents: 0, currency: 'USD', isActiveState: false,
    autosave: null, updateSaveLabel: () => {},
  };
  const isActive = (): boolean => !disposed && !ctx.signal.aborted;
  void hydrateProductEditor(ctx, container, actionsBar, state, isActive);
  const abortHandler = (): void => {
    disposed = true;
    state.autosaveCleanup?.();
    state.autosaveCleanup = undefined;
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
    },
  };
}
