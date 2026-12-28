/* wandori.os O�� Entry Point
 * Inicializa el router, estilos, layout y paginas. */

/* Estilos */
import './styles/base-styles';
import './styles/desktop-styles';
import './features/visibility/estilos.css';

/* Runtime y bootstrap */
import './features/runtime/apps/app-registration';
/* VST embebidos (plan VSTREP F3): registro lazy fuera del fan-out de app-registration */
import './features/runtime/apps/diferidas/app-registration-vst';
/* Navegador: programa con la portada 3D de todos los VST (tambien lazy) */
import './features/runtime/apps/diferidas/app-registration-navegador';
/* lowAn: motor 3D PS2 agent-native embebido en iframe lazy (/apps/lowan/) */
import './features/runtime/apps/diferidas/app-registration-lowan';
import './features/runtime/commands';
import { initApp } from './app/bootstrap';

/* Arrancar cuando el DOM este listo */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { void initApp(); });
} else {
  void initApp();
}
