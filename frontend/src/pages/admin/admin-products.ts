/* wandori.os — Admin Products
 * Listado/orquestador de productos; el editor vive en la app lazy `product-editor`.
 * [297A-14] No crea modales ni contiene el formulario editorial. */

import { createEl } from '../../utils/dom';
import { ProductService } from '../../services';
import { showToast } from '../../components/ui/toast';
import { subscribeProductEditorSaved } from '../../features/runtime/events/product-editor-events';
import type { Product } from '../../api/types';
import { createAdminList } from './admin-list';

function openProductEditorDeferred(product?: Product): void {
  void import('../../features/runtime/session/route-app-adapter')
    .then(({ openAppWindow }) => {
      const params = product ? { productId: product.id } : undefined;
      return openAppWindow('product-editor', params);
    })
    .catch(() => {
      showToast('no se pudo abrir el editor de productos');
    });
}

export { openProductEditorDeferred as openProductEditor };

function formatPrice(product: Product): string {
  const value = (product.price_cents / 100).toFixed(2);
  return `$${value} ${product.currency}`;
}

const productList = createAdminList<Product>({
  key: 'products',
  emptyText: 'no hay productos',
  errorText: 'error al cargar productos',
  confirmDelete: (product) => `eliminar "${product.name}"?`,
  deleteToast: 'producto eliminado',
  load: () => ProductService.listAll(),
  subscribe: subscribeProductEditorSaved,
  renderInfo: (product) => createEl('span', {
    textContent: `${product.name}${product.is_active ? '' : ' (inactivo)'} — ${formatPrice(product)}`,
  }),
  onEdit: (product) => openProductEditorDeferred(product),
  onDelete: (product) => ProductService.delete(product.id),
});

export function disposeProductList(container: HTMLElement): void {
  productList.dispose(container);
}

export function disposeAdminProductLists(page: HTMLElement): void {
  productList.disposePage(page);
}

export function renderProductList(container: HTMLElement): Promise<void> {
  return productList.render(container);
}
