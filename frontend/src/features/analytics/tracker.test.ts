/* [ANLT-2026-11-22] El guard central del tracker: un target_id no-UUID
 * degradaría el lote entero (422) y se reintentaría en bucle. Aquí se mueve
 * a metadata.targetKey; los UUID reales pasan intactos. */

import { describe, expect, it } from 'vitest';
import { sanitizarTargetId } from './tracker';

describe('sanitizarTargetId', () => {
  it('degrada un slug a metadata.targetKey y quita target_id', () => {
    expect(sanitizarTargetId({ event_type: 'app', target_type: 'app', target_id: 'store' }))
      .toEqual({ event_type: 'app', target_type: 'app', metadata: { targetKey: 'store' } });
  });

  it('conserva un UUID real y su metadata previos', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(sanitizarTargetId({ event_type: 'click', target_type: 'article', target_id: id, metadata: { a: 1 } }))
      .toEqual({ event_type: 'click', target_type: 'article', target_id: id, metadata: { a: 1 } });
  });

  it('no toca eventos sin target_id', () => {
    expect(sanitizarTargetId({ event_type: 'page_view', target_type: 'page', metadata: { page: '/x' } }))
      .toEqual({ event_type: 'page_view', target_type: 'page', metadata: { page: '/x' } });
  });
});
