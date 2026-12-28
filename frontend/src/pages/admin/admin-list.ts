/* wandori.os — Motor unico de listas Admin
 * Las listas de articulos, proyectos y productos comparten carga, estados
 * (cargando/error/vacio), suscripcion a eventos del editor, generaciones para
 * descartar respuestas viejas y borrado con confirmacion. Cada modulo aporta
 * solo su configuracion declarativa. */

import { Pencil, Trash2 } from 'lucide';
import { crearIcono as createElement } from '../../components/ui/icons/crear-icono';
import { safeRun, safeClick } from '../../utils/safe-async';
import { tryCatch } from '../../utils/result';
import { createEl } from '../../utils/dom';
import { createVacio } from '../../components/ui/empty-state';
import { showConfirm } from '../../components/ui/dialogos/confirm';
import { showToast } from '../../components/ui/toast';

export interface AdminListConfig<T> {
  /** Clave estable para localizar contenedores (data-admin-list). */
  readonly key: string;
  readonly emptyText: string;
  readonly errorText: string;
  readonly confirmDelete: (item: T) => string;
  readonly deleteToast: string;
  readonly load: () => Promise<readonly T[]>;
  readonly subscribe: (onChange: () => void) => () => void;
  /** Se ejecuta antes de cada recarga disparada por un evento del dominio. */
  readonly onEvent?: () => void;
  readonly renderInfo: (item: T) => HTMLElement;
  readonly onEdit: (item: T) => void;
  readonly onDelete: (item: T) => Promise<unknown>;
  /** Efectos tras borrar (cache, eventos). Si handledByEvent es true, la
   * recarga la dispara la suscripcion y no se relanza a mano. */
  readonly afterDelete?: (item: T) => void;
  readonly handledByEvent?: boolean;
}

export interface AdminList {
  readonly render: (container: HTMLElement) => Promise<void>;
  readonly dispose: (container: HTMLElement) => void;
  readonly disposePage: (page: HTMLElement) => void;
}

function createAdminRow<T>(
  config: AdminListConfig<T>,
  item: T,
  reload: () => Promise<void>,
): HTMLElement {
  const editButton = createEl('button', {
    type: 'button', className: 'boton-icono', ariaLabel: 'Editar', title: 'Editar',
  }, createElement(Pencil));
  editButton.addEventListener('click', () => config.onEdit(item));

  const deleteButton = createEl('button', {
    type: 'button', className: 'boton-icono', ariaLabel: 'Eliminar', title: 'Eliminar',
  }, createElement(Trash2));
  deleteButton.addEventListener('click', safeClick(async () => {
    const confirmed = await showConfirm(config.confirmDelete(item));
    if (!confirmed) return;
    deleteButton.disabled = true;
    const result = await safeRun(config.onDelete(item), 'error al eliminar');
    if (!result.ok) {
      deleteButton.disabled = false;
      return;
    }
    showToast(config.deleteToast);
    config.afterDelete?.(item);
    if (!config.handledByEvent) await reload();
  }));

  const actions = createEl('div', { className: 'admin-acciones' }, editButton, deleteButton);
  return createEl('div', { className: 'admin-item vst-fila' }, config.renderInfo(item), actions);
}

export function createAdminList<T>(config: AdminListConfig<T>): AdminList {
  const cleanups = new WeakMap<HTMLElement, () => void>();
  const generations = new WeakMap<HTMLElement, number>();

  const dispose = (container: HTMLElement): void => {
    cleanups.get(container)?.();
    cleanups.delete(container);
    generations.delete(container);
  };

  const ensureSubscription = (container: HTMLElement): void => {
    if (cleanups.has(container)) return;
    cleanups.set(container, config.subscribe(() => {
      config.onEvent?.();
      if (!container.isConnected) {
        dispose(container);
        return;
      }
      void render(container);
    }));
  };

  const render = async (container: HTMLElement): Promise<void> => {
    ensureSubscription(container);
    const generation = (generations.get(container) ?? 0) + 1;
    generations.set(container, generation);
    container.classList.add('admin-lista');
    container.dataset.adminList = config.key;
    container.textContent = '';
    container.appendChild(createEl('p', { className: 'cargando', textContent: 'cargando...' }));

    const listResult = await tryCatch(config.load());
    if (generations.get(container) !== generation) return;
    container.textContent = '';
    if (!listResult.ok) {
      container.appendChild(createVacio(config.errorText));
      return;
    }
    for (const item of listResult.value) {
      container.appendChild(createAdminRow(config, item, () => render(container)));
    }
    if (listResult.value.length === 0) container.appendChild(createVacio(config.emptyText));
  };

  const disposePage = (page: HTMLElement): void => {
    page.querySelectorAll<HTMLElement>(`[data-admin-list="${config.key}"]`).forEach(dispose);
  };

  return { render, dispose, disposePage };
}
