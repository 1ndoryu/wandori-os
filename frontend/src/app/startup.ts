import { AuthService } from '../services';
import { authStore } from '../store';
import { setActorCategory } from '../features/analytics/dispatcher';
import { loadProfileSettings } from '../features/settings/settings-repo';
import { fetchWorkspaceRelease } from '../features/runtime/workspace/workspace-store';
import { inicializarVisibilidad } from '../features/visibility/store';

export async function initializeSessionAndSettings(): Promise<void> {
  /* VIS-2026-12-28: carga claves ocultas y aplica dataset del modo visibilidad. */
  inicializarVisibilidad();
  /* Arranque sin waterfall (auditoría F3): release, sesión y settings de
   * perfil son independientes y van en paralelo (antes: tres esperas en
   * serie). fetchWorkspaceRelease rebasea el overlay al llegar [297A-11] y
   * AuthService.me() solo fija authStore y la categoría [297A-8], no el árbol. */
  const authPromise = AuthService.me()
    .then((auth) => {
      setActorCategory(auth.capability === 'public' ? 'anonymous' : auth.capability);
    })
    .catch(() => {
      /* No hay sesión válida — permanecer como invitado */
      authStore.set({ isAuthenticated: false, userId: null, capability: 'public' });
      setActorCategory('anonymous');
    });
  await Promise.allSettled([
    fetchWorkspaceRelease(),
    authPromise,
    loadProfileSettings(),
  ]);
}
