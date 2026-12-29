/* wandori.os — tipos de la escena 3D del Navegador (escena3d/).
 * [por que] La escena se retiró de la página (VIS-2026-12-28) y three.js ya no
 * es dependencia: el módulo entra por parámetro en los .mjs, así que aquí basta
 * con un tipo local para describirlo. */

/** Lo que la escena espera de three.js: el módulo entra por parámetro (no se importa). */
export type ModuloThree = Record<string, unknown>;

/** Constructor de OrbitControls: recibe la cámara y el lienzo. */
export type ConstructorOrbitControls = new (camara: unknown, lienzo: unknown) => unknown;

export interface ItemCatalogoVst {
  slug: string;
  nombre: string;
  subtitulo: string;
  crearVst: (THREE: ModuloThree, opciones?: { grosor?: number }) => unknown;
}

export interface BancoAudio {
  precargar: () => AudioContext | null;
  cargarMuestra: (slug: string, url: string) => Promise<boolean>;
  tocarNota: (slug: string, midi: number, velocidad?: number) => void;
  setSilenciado: (s: boolean) => void;
  isSilenciado: () => boolean;
}

export interface EscenaWandorius {
  siguiente: () => void;
  anterior: () => void;
  irA: (indice: number) => void;
  actual: () => ItemCatalogoVst;
  destruir: () => void;
  setApariencia: (parcial?: Record<string, unknown>) => void;
}
