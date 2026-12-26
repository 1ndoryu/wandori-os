export interface ItemCatalogoVst {
  slug: string;
  nombre: string;
  subtitulo: string;
  crearVst: (THREE: typeof import('three'), opciones?: { grosor?: number; moleteado?: string }) => unknown;
}

export interface BancoAudio {
  precargar: () => AudioContext | null;
  cargarMuestra: (slug: string, url: string) => Promise<boolean>;
  tocarNota: (slug: string, midi: number, velocidad?: number) => void;
  setSilenciado: (s: boolean) => void;
  isSilenciado: () => boolean;
}

export interface EstadisticasEscena {
  fps: number;
  llamadas: number;
  triangulos: number;
}

export interface AparienciaEscena {
  preset?: string;
  texturaChasis?: string;
  escalaTextura?: number;
  relieveChasis?: number;
  colorChasis?: string;
  metalicidad?: number;
  rugosidad?: number;
  reflejo?: number;
  reflejoPlaca?: number;
  texturaTeclas?: string;
  colorTecla?: string;
  rugosidadTecla?: number;
  colorAcento?: string;
  colorPerilla?: string;
  moleteado?: string;
  colorHalo?: string;
  intensidadHalo?: number;
  estudio?: string;
  exposicion?: number;
  flotar?: number;
  distanciaCamara?: number;
  [clave: string]: unknown;
}

export interface EscenaWandorius {
  siguiente: () => void;
  anterior: () => void;
  irA: (indice: number) => void;
  actual: () => ItemCatalogoVst;
  reencuadrar: () => void;
  getApariencia: () => AparienciaEscena;
  getEstadisticas: () => EstadisticasEscena;
  destruir: () => void;
  setApariencia: (parcial?: AparienciaEscena) => void;
}
