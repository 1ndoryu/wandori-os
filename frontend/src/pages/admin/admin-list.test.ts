import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAdminList } from './admin-list';

beforeEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('createAdminList (motor unico de listas Admin)', () => {
  it('carga, pinta filas, invoca editar y limpia por página', async () => {
    expect(document.body.children).toHaveLength(0);
    const onEdit = vi.fn();
    const unsubscribe = vi.fn();
    const list = createAdminList({
      key: 'demo',
      emptyText: 'no hay demos',
      errorText: 'error al cargar',
      confirmDelete: (item: { id: string; name: string }) => 'eliminar ' + item.name,
      deleteToast: 'eliminado',
      load: async () => [{ id: '1', name: 'uno' }, { id: '2', name: 'dos' }],
      subscribe: () => unsubscribe,
      renderInfo: () => document.createElement('span'),
      onEdit,
      onDelete: async () => undefined,
    });
    const page = document.createElement('div');
    const container = document.createElement('div');
    page.appendChild(container);
    document.body.appendChild(page);

    await list.render(container);
    expect(container.dataset.adminList).toBe('demo');
    expect(container.classList.contains('admin-lista')).toBe(true);
    const rows = container.querySelectorAll('.admin-item');
    expect(rows).toHaveLength(2);
    const editBtn = rows[0]?.querySelector<HTMLButtonElement>('button[aria-label="Editar"]') as HTMLButtonElement;
    const deleteBtn = rows[0]?.querySelector<HTMLButtonElement>('button[aria-label="Eliminar"]') as HTMLButtonElement;
    expect(editBtn.querySelector('svg')).not.toBeNull();
    expect(deleteBtn.querySelector('svg')).not.toBeNull();
    expect(editBtn.textContent?.trim()).toBe('');
    expect(deleteBtn.textContent?.trim()).toBe('');
    editBtn.click();
    expect(onEdit).toHaveBeenCalledWith({ id: '1', name: 'uno' });

    list.disposePage(page);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('muestra error al fallar la carga y vacio sin elementos', async () => {
    expect(createAdminList).toBeTypeOf('function');
    const base = {
      key: 'demo2',
      emptyText: 'no hay demos',
      errorText: 'error al cargar',
      confirmDelete: () => '',
      deleteToast: '',
      subscribe: () => () => {},
      renderInfo: () => document.createElement('span'),
      onEdit: () => {},
      onDelete: async () => undefined,
    } as const;
    const errorList = createAdminList({ ...base, load: async () => { throw new Error('x'); } });
    const c1 = document.createElement('div');
    await errorList.render(c1);
    expect(c1.textContent).toContain('Error al cargar');

    const emptyList = createAdminList({ ...base, key: 'demo3', load: async () => [] });
    const c2 = document.createElement('div');
    await emptyList.render(c2);
    expect(c2.textContent).toContain('No hay demos');
  });
});
