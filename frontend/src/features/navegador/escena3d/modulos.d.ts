declare module '*/gramo-3d.mjs' {
  import type { ModuloThree } from './escena';
  export function crearGramo3D(three: ModuloThree, opciones?: { grosor?: number }): unknown;
}

declare module '*/replica-3d.mjs' {
  import type { ModuloThree } from './escena';
  export function crearReplica3D(three: ModuloThree, opciones?: { grosor?: number }): unknown;
}

declare module '*/audio-preview.mjs' {
  import type { BancoAudio } from './escena';
  export function crearBancoAudio(): BancoAudio;
}

declare module '*/escena-wandorius-3d.mjs' {
  import type { BancoAudio, ConstructorOrbitControls, EscenaWandorius, ItemCatalogoVst, ModuloThree } from './escena';

  export function crearEscenaWandorius(
    three: ModuloThree,
    orbitControls: ConstructorOrbitControls,
    opciones: {
      canvas: HTMLCanvasElement;
      catalogo: ItemCatalogoVst[];
      bancoAudio?: BancoAudio;
      apariencia?: Record<string, unknown>;
      alCambiarVst?: (meta: ItemCatalogoVst, indice: number, total: number) => void;
      raiz?: HTMLElement;
    },
  ): EscenaWandorius;
}
