/* wandori.os - Comandos del modo visibilidad (VIS-2026-12-28).
 * visibilidad:hacer-publico / visibilidad:hacer-privado actuan sobre los
 * targets del menu contextual (escritorio/Finder/movil) via el adaptador
 * unico alternarVisibilidad; visibilidad:alternar-modo enciende el modo. */

import { Eye, EyeOff } from 'lucide';
import { CommandRegistry, adminOnly, type CommandContext, type CommandResult } from '../command-registry';
import { authStore } from '../../../store';
import {
  alternarModoVisibilidad,
  alternarVisibilidad,
  modoVisibilidadStore,
  visibilidadStore,
} from '../../visibility/store';

function itemsDelCatalogo() {
  return visibilidadStore.get().catalogo?.items ?? [];
}

function itemDeTarget(id: string, kind?: string) {
  const items = itemsDelCatalogo();
  if (kind === 'app') {
    return items.find((i) => i.kind === 'app' && i.key === id) ?? items.find((i) => i.key === id) ?? null;
  }
  return items.find((i) => i.key === id) ?? null;
}

async function ejecutarCambio(ctx: CommandContext | undefined, esPublico: boolean): Promise<CommandResult> {
  if (!modoVisibilidadStore.get()) return { status: 'failure', reason: 'modo visibilidad inactivo' };
  const targets = ctx?.targets ?? [];
  if (targets.length === 0) return { status: 'failure', reason: 'sin objetivo' };
  const requerida = esPublico ? 'hacer-publico' : 'hacer-privado';
  let cambios = 0;
  for (const target of targets) {
    const item = itemDeTarget(target.id, target.kind);
    if (!item || item.estado === 'solo_admin') continue;
    if (!item.actions.includes(requerida)) continue;
    if (await alternarVisibilidad(item, esPublico)) cambios += 1;
  }
  return cambios > 0 ? { status: 'success' } : { status: 'failure', reason: 'sin cambios' };
}

function disponibleCambio(ctx: CommandContext, requerida: 'hacer-publico' | 'hacer-privado') {
  if (!modoVisibilidadStore.get() || authStore.get().capability !== 'admin') {
    return { state: 'hidden' as const, reason: 'modo visibilidad inactivo' };
  }
  const aplicables = (ctx.targets ?? []).filter((t) => {
    const item = itemDeTarget(t.id, t.kind);
    return item?.actions.includes(requerida) ?? false;
  });
  return aplicables.length > 0
    ? { state: 'enabled' as const }
    : { state: 'disabled' as const, reason: 'sin items aplicables' };
}

CommandRegistry.register(adminOnly({
  id: 'visibilidad:alternar-modo',
  label: 'Modo visibilidad',
  icon: Eye,
  order: 30,
  contexts: ['desktop', 'icon', 'folder'],
  undoPolicy: 'none',
  analyticsEvent: 'visibility.toggle_mode',
  isAvailable: () => (authStore.get().capability === 'admin'
    ? { state: 'enabled' as const }
    : { state: 'hidden' as const, reason: 'solo admin' }),
  execute: async (): Promise<CommandResult> => {
    await alternarModoVisibilidad();
    return { status: 'success' };
  },
}));

CommandRegistry.register(adminOnly({
  id: 'visibilidad:hacer-publico',
  label: 'Hacer público',
  icon: Eye,
  order: 22,
  contexts: ['icon', 'folder'],
  undoPolicy: 'none',
  analyticsEvent: 'visibility.make_public',
  isAvailable: (ctx: CommandContext) => disponibleCambio(ctx, 'hacer-publico'),
  execute: async (ctx?: CommandContext): Promise<CommandResult> => ejecutarCambio(ctx, true),
}));

CommandRegistry.register(adminOnly({
  id: 'visibilidad:hacer-privado',
  label: 'Hacer privado',
  icon: EyeOff,
  order: 22,
  contexts: ['icon', 'folder'],
  undoPolicy: 'none',
  analyticsEvent: 'visibility.make_private',
  isAvailable: (ctx: CommandContext) => disponibleCambio(ctx, 'hacer-privado'),
  execute: async (ctx?: CommandContext): Promise<CommandResult> => ejecutarCambio(ctx, false),
}));
