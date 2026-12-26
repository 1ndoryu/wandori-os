export interface ItemCatalogoVst {
  slug: string;
  nombre: string;
  subtitulo: string;
  crearVst: (THREE: typeof import('three'), opciones?: { grosor?: number }) => unknown;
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
