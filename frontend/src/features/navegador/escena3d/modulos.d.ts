declare module '*/gramo-3d.mjs' {
  import type * as THREE from 'three';
  export function crearGramo3D(three: typeof THREE, opciones?: { grosor?: number }): unknown;
}

declare module '*/replica-3d.mjs' {
  import type * as THREE from 'three';
  export function crearReplica3D(three: typeof THREE, opciones?: { grosor?: number }): unknown;
}

declare module '*/audio-preview.mjs' {
  import type { BancoAudio } from './escena';
  export function crearBancoAudio(): BancoAudio;
}

declare module '*/escena-wandorius-3d.mjs' {
  import type * as THREE from 'three';
  import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import type { BancoAudio, EscenaWandorius, ItemCatalogoVst } from './escena';

  export function crearEscenaWandorius(
    three: typeof THREE,
    orbitControls: typeof OrbitControls,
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
