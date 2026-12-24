import { initThemeStore } from '../features/runtime/sync/theme-store';
import { initPreferencesSync } from '../features/runtime/sync/preferences-sync';
import { initAppearanceSync } from '../features/runtime/sync/appearance-sync';
import { initOverlaySync } from '../features/runtime/workspace/sync/overlay-sync';
import { initArticleNotasSync } from '../features/runtime/workspace/sync/article-notas-sync';

export function initRuntimeSyncs(): () => void {
  /* [297A-18] Aplicar tema persistido y escuchar al SO antes de renderizar
   * (el anti-flash de index.html ya puso data-tema en la primera pintura). */
  initThemeStore();
  const stops = [
    initPreferencesSync(),
    initAppearanceSync(),
    initOverlaySync(),
    /* [018A-76] Puente artículo → escritorio: al publicar, garantiza la carpeta
     * real "Notas" y coloca el artículo dentro. Idempotente. */
    initArticleNotasSync(),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}
