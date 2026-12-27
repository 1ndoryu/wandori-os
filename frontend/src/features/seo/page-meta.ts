/* Page Meta por ruta: titulo/descripcion/canonical/noindex al navegar.
 * Reutiliza updateMeta (marca/dominio desde features/site). Las rutas de
 * contenido (article, about, gallery, projects) devuelven null: las cubren
 * sus paginas. Las privadas llevan noindex. */

import { onNavigate, getCurrentPath } from '../../router';
import { siteName } from '../site';
import { setVstJsonLd, updateMeta } from './meta';

interface PageMeta {
  title: string;
  description: string;
  robots?: string;
}

const NOINDEX = 'noindex, follow';

function metaForPath(pathname: string): PageMeta | null {
  const nombre = siteName();
  const desc = (texto: string): string => texto;
  if (pathname === '/' || pathname === '') {
    return { title: 'escritorio', description: `tu escritorio en ${nombre} - blog, portfolio y proyectos` };
  }
  if (pathname === '/login') {
    return { title: 'cuenta inicia sesión', description: `inicia sesión en tu cuenta de ${nombre}`, robots: NOINDEX };
  }
  if (pathname === '/verify-email') {
    return { title: 'verificar correo', description: 'verifica tu dirección de correo para activar la cuenta', robots: NOINDEX };
  }
  if (pathname === '/reset-password') {
    return { title: 'restablecer contraseña', description: 'restablece la contraseña de tu cuenta', robots: NOINDEX };
  }
  if (pathname === '/checkout/success' || pathname === '/checkout/cancel') {
    return {
      title: pathname === '/checkout/success' ? 'pedido realizado' : 'pedido cancelado',
      description: `estado de tu pedido en ${nombre}`,
      robots: NOINDEX,
    };
  }
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return { title: 'administración', description: 'panel de administración', robots: NOINDEX };
  }
  if (pathname === '/store') {
    return { title: 'tienda', description: `productos digitales en ${nombre}` };
  }
  if (pathname === '/orders') {
    return { title: 'mis pedidos', description: 'historial de pedidos de tu cuenta', robots: NOINDEX };
  }
  if (pathname === '/downloads') {
    return { title: 'mis descargas', description: 'descargas de tu cuenta', robots: NOINDEX };
  }
  if (pathname === '/task') {
    return { title: 'Task', description: desc(`Task en ${nombre}`) };
  }
  if (pathname === '/replica') {
    return { title: 'replica', description: desc(`replica en ${nombre}`) };
  }
  if (pathname === '/gramo') {
    return { title: 'gramo', description: desc(`gramo en ${nombre}`) };
  }
  if (pathname === '/separador') {
    return { title: 'separador', description: desc(`separador en ${nombre}`) };
  }
  if (pathname === '/pulso') {
    return { title: 'pulso', description: desc(`pulso en ${nombre}`) };
  }
  if (pathname === '/navegador') {
    return { title: 'navegador', description: desc(`navegador en ${nombre}`) };
  }
  /* Rutas de contenido: las cubren sus paginas (article/about/gallery/projects). */
  if (['/article', '/about', '/gallery', '/projects'].some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return null;
  }
  return { title: 'página no encontrada', description: 'esta página no existe', robots: 'noindex, follow' };
}

/** Aplica la meta de la ruta actual; devuelve teardown idempotente. */
export function initPageMeta(): () => void {
  const apply = (): void => {
    const ruta = getCurrentPath();
    const meta = metaForPath(ruta);
    if (meta) updateMeta({ title: meta.title, description: meta.description, robots: meta.robots });
    /* Los VST llevan ficha SoftwareApplication; en el resto de rutas no hace nada. */
    setVstJsonLd(ruta.replace(/^\/+|\/+$/g, ''));
  };
  const stop = onNavigate(apply);
  apply();
  return stop;
}

export { metaForPath };
