import { addRoute } from '../router';
import { createAccountView } from '../features/runtime/apps/account-view';
import { renderHome } from '../pages/home';
import { renderArticle } from '../pages/article';
import { renderAbout } from '../pages/about';
import { renderGallery } from '../pages/gallery';
import { renderProjects } from '../pages/projects';
import { renderCheckoutSuccess, renderCheckoutCancel } from '../pages/checkout';
import { renderVerifyEmail } from '../pages/verify-email';
import { renderResetPassword } from '../pages/reset-password';
import { renderAuthPlugin } from '../pages/auth-plugin';

export function registerAppRoutes(): void {
  addRoute({ path: '/', render: () => renderHome() });
  addRoute({ path: '/article/:slug', render: params => renderArticle(params) });
  addRoute({ path: '/about', render: () => renderAbout() });
  addRoute({ path: '/gallery', render: () => renderGallery() });
  addRoute({ path: '/projects', render: () => renderProjects() });
  /* `/login` es el deep link canónico de Cuenta; si el adapter aún no está
   * montado, el router conserva el mismo contenido como fallback. */
  addRoute({ path: '/login', render: (_params, ctx) => createAccountView(ctx) });
  /* [297A-13] Destino del enlace de verificación por correo (token de un solo uso). */
  addRoute({ path: '/verify-email', render: (_params, ctx) => renderVerifyEmail(ctx) });
  /* [297A-13] Destino del enlace de recuperación: consume el token y fija la
   * nueva contraseña (POST /api/auth/password-reset/confirm). */
  addRoute({ path: '/reset-password', render: (_params, ctx) => renderResetPassword(ctx) });
  /* [UNIF-2026-12-24] Pagina PKCE que abre plugin-base en el navegador. */
  addRoute({ path: '/auth/plugin', render: (_params, ctx) => renderAuthPlugin(ctx) });
  addRoute({ path: '/checkout/success', render: () => renderCheckoutSuccess() });
  addRoute({ path: '/checkout/cancel', render: () => renderCheckoutCancel() });
}
