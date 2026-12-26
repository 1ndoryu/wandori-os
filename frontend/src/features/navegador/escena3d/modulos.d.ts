declare module '*/lab-3d.mjs' {
  import type * as THREE from 'three';
  export function crearLab3D(three: typeof THREE, opciones?: { grosor?: number; moleteado?: string }): unknown;
}

declare module '*/gramo-3d.mjs' {
  import type * as THREE from 'three';
  export function crearGramo3D(three: typeof THREE, opciones?: { grosor?: number; moleteado?: string }): unknown;
}

declare module '*/replica-3d.mjs' {
  import type * as THREE from 'three';
  export function crearReplica3D(three: typeof THREE, opciones?: { grosor?: number; moleteado?: string }): unknown;
}

declare module '*/nucleo/materiales-3d.mjs' {
  import type { AparienciaEscena } from './escena';
  export const PRESETS_APARIENCIA: Record<string, AparienciaEscena & { nombre: string }>;
  export const APARIENCIA_DEFECTO: AparienciaEscena;
}

declare module '*/audio-preview.mjs' {
  import type { BancoAudio } from './escena';
  export function crearBancoAudio(): BancoAudio;
}

declare module '*/escena-wandorius-3d.mjs' {
  import type * as THREE from 'three';
  import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import type { AparienciaEscena, BancoAudio, EscenaWandorius, ItemCatalogoVst } from './escena';

  export function crearEscenaWandorius(
    three: typeof THREE,
    orbitControls: typeof OrbitControls,
    opciones: {
      canvas: HTMLCanvasElement;
      catalogo: ItemCatalogoVst[];
      bancoAudio?: BancoAudio;
      apariencia?: AparienciaEscena;
      alCambiarVst?: (meta: ItemCatalogoVst, indice: number, total: number) => void;
      raiz?: HTMLElement;
    },
  ): EscenaWandorius;
}
