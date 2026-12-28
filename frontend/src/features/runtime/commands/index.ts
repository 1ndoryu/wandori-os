/* wandori.os — Commands Index
 * Barrel import que registra todos los comandos del OS como side-effects.
 * Reemplaza el antiguo command-registration.ts monolítico. */

import './window-commands';
import './workspace/geometry-commands';
import './app-commands';
import './workspace/workspace-commands';
import './workspace/workspace-node-commands';
import './workspace/workspace-reorder-commands';
import './toolbar-commands';
import './workspace/finder-commands';
import './navigation-commands';
import './theme-commands';
import './profile-commands';
import './resource-commands';
import './visibility-commands';

export { initKeyboardShortcuts } from './keyboard-handler';
