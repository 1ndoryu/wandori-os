/* wandori.os — Navegador · página «Todos los VST» (wandori.us/vst)
 * Escenario 3D interactivo: incluye LAB-01 (banco ligero de pruebas de materiales
 * y texturas con 1 perilla, 1 pantalla, 2 teclas y 1 fader) seguido de Gramo y
 * Réplica, más un panel plegable de ajustes 3D en vivo que aplica a los tres. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createEl } from '../../utils/dom';
import { generatedFetcher, unwrapGeneratedResponse, type GeneratedResponse } from '../../api/client';
import { authStore } from '../../store';
import { crearBancoAudio } from './escena3d/audio-preview.mjs';
import { crearEscenaWandorius } from './escena3d/escena-wandorius-3d.mjs';
import type { EscenaWandorius, ItemCatalogoVst } from './escena3d/escena';
import { crearLab3D } from './escena3d/instrumentos/lab-3d.mjs';
import { crearGramo3D } from './escena3d/instrumentos/gramo-3d.mjs';
import { crearReplica3D } from './escena3d/instrumentos/replica-3d.mjs';
import { crearConfigurador3D, type PanelConfigurador3D } from './configurador-3d';
import './pagina-vst.css';

export interface VistaPagina {
  destroy(): void;
}

interface Ficha {
  readonly slug: string;
  readonly nombre: string;
  readonly pista: string;
  readonly descargable: boolean;
  readonly crearVst: ItemCatalogoVst['crearVst'];
}

const FICHAS: readonly Ficha[] = [
  {
    slug: 'lab',
    nombre: 'LAB-01',
    pista: 'BANCO 3D · GIRA LA PERILLA, MUEVE EL FADER O PULSA C4/G4',
    descargable: false,
    crearVst: crearLab3D,
  },
  {
    slug: 'gramo',
    nombre: 'GRAMO',
    pista: 'INSTRUMENTO GRANULAR · PULSA LAS TECLAS PARA SONAR',
    descargable: true,
    crearVst: crearGramo3D,
  },
  {
    slug: 'replica',
    nombre: 'REPLICA',
    pista: 'SINTETIZADOR ADITIVO · PULSA LAS TECLAS PARA SONAR',
    descargable: true,
    crearVst: crearReplica3D,
  },
];

const CATALOGO: ItemCatalogoVst[] = FICHAS.map((f) => ({
  slug: f.slug,
  nombre: f.nombre,
  subtitulo: f.pista,
  crearVst: f.crearVst,
}));

interface UltimaApi {
  latest_version: string;
  artifact?: { id?: string; filename?: string; size_bytes?: number } | null;
}

interface VersionPublicada {
  readonly version: string;
  readonly url: string;
  readonly archivo: string;
}

interface Nodos {
  readonly raiz: HTMLDivElement;
  readonly lienzo: HTMLCanvasElement;
  readonly cargando: HTMLParagraphElement;
  readonly flechaAnt: HTMLButtonElement;
  readonly flechaSig: HTMLButtonElement;
  readonly botonDescargar: HTMLButtonElement;
  readonly nombreDock: HTMLSpanElement;
  readonly indiceDock: HTMLSpanElement;
  readonly pista: HTMLParagraphElement;
  readonly configurador: PanelConfigurador3D;
}

interface EstadoVst extends Nodos {
  readonly versiones: Map<string, VersionPublicada | null>;
  readonly bancoAudio: ReturnType<typeof crearBancoAudio>;
  indice: number;
  escena3d: EscenaWandorius | null;
  versionesListas: boolean;
  destruida: boolean;
}

async function pedirJson<T>(ruta: string): Promise<T> {
  const respuesta = await generatedFetcher<GeneratedResponse<T>>(ruta);
  return unwrapGeneratedResponse<T>(respuesta, [200]);
}

function crearFlecha(texto: string, etiqueta: string): HTMLButtonElement {
  const boton = createEl('button', { type: 'button', className: 'vst-dock__flecha', textContent: texto });
  boton.setAttribute('aria-label', etiqueta);
  return boton;
}

function crearNodos(): Nodos {
  const raiz = createEl('div', { className: 'pagina-vst' });
  raiz.tabIndex = -1;
  const configurador = crearConfigurador3D();

  const nav = createEl(
    'header',
    { className: 'pagina-vst__nav' },
    createEl('span', { className: 'pagina-vst__marca' },
      createEl('span', { className: 'pagina-vst__marca-cuadro', 'aria-hidden': 'true' }),
      createEl('span', { textContent: 'WANDORI.US' }),
    ),
    configurador.botonToggle,
  );
  const lienzo = createEl('canvas', { className: 'pagina-vst__lienzo' });
  lienzo.setAttribute('aria-label', 'Escena 3D de los instrumentos');
  const cargando = createEl('p', { className: 'pagina-vst__cargando', textContent: 'Cargando escena…' });
  const escena = createEl('div', { className: 'pagina-vst__escena' }, lienzo, cargando, configurador.panel);

  const flechaAnt = crearFlecha('‹', 'Instrumento anterior');
  const flechaSig = crearFlecha('›', 'Instrumento siguiente');
  const nombreDock = createEl('span', { className: 'vst-dock__nombre', textContent: FICHAS[0].nombre });
  const indiceDock = createEl('span', { className: 'vst-dock__indice' });
  const centroDock = createEl('div', { className: 'vst-dock__centro' }, nombreDock, indiceDock);
  const botonDescargar = createEl('button', { type: 'button', className: 'vst-dock__descargar', textContent: 'Descargar' });
  const dock = createEl('div', { className: 'vst-dock', role: 'region' }, flechaAnt, centroDock, botonDescargar, flechaSig);
  dock.setAttribute('aria-label', 'Selector de instrumento');
  const pista = createEl('p', { className: 'pagina-vst__pista', textContent: FICHAS[0].pista });
  const pie = createEl('footer', { className: 'pagina-vst__pie' }, dock, pista);

  raiz.append(nav, escena, pie);
  return { raiz, lienzo, cargando, flechaAnt, flechaSig, botonDescargar, nombreDock, indiceDock, pista, configurador };
}

function abrirCuenta(): void {
  void import('../runtime/session/route-app-adapter')
    .then((m) => m.openAppWindow('account'))
    .catch((err: unknown) => console.warn('[navegador] no se pudo abrir la cuenta', err));
}

function intentarDescarga(estado: EstadoVst, slug: string): void {
  const version = estado.versiones.get(slug);
  if (!version) return;
  /* El binario lo sirve el backend con la cookie de sesión (correo confirmado). */
  if (!authStore.get().isAuthenticated) {
    abrirCuenta();
    return;
  }
  const enlace = document.createElement('a');
  enlace.href = version.url;
  if (version.archivo) enlace.download = version.archivo;
  enlace.rel = 'noopener';
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
}

function pintarDock(estado: EstadoVst): void {
  const ficha = FICHAS[estado.indice] ?? FICHAS[0];
  estado.nombreDock.textContent = ficha.nombre;
  estado.indiceDock.textContent = `${String(estado.indice + 1).padStart(2, '0')}/${String(FICHAS.length).padStart(2, '0')}`;
  estado.pista.textContent = ficha.pista;
  if (!ficha.descargable) {
    estado.botonDescargar.disabled = true;
    estado.botonDescargar.textContent = 'Banco 3D';
    estado.botonDescargar.title = 'Modelo de pruebas de materiales e iluminación';
  } else {
    const version = estado.versiones.get(ficha.slug) ?? null;
    estado.botonDescargar.disabled = !version;
    if (version) {
      estado.botonDescargar.textContent = `Descargar v${version.version}`;
      estado.botonDescargar.title = authStore.get().isAuthenticated
        ? 'Descarga el instalador para Windows'
        : 'Entra en tu cuenta para descargar';
    } else {
      estado.botonDescargar.textContent = estado.versionesListas ? 'Próximamente' : 'Descargar';
      estado.botonDescargar.title = estado.versionesListas ? 'Aún no hay instalador publicado' : 'Consultando descargas…';
    }
  }
  estado.flechaAnt.disabled = FICHAS.length < 2;
  estado.flechaSig.disabled = FICHAS.length < 2;
}

function versionDe(ultima: UltimaApi | null): VersionPublicada | null {
  const id = ultima?.artifact?.id;
  if (!ultima || !id) return null;
  return {
    version: ultima.latest_version,
    url: `/api/plugins/downloads/${encodeURIComponent(id)}`,
    archivo: ultima.artifact?.filename ?? '',
  };
}

async function pedirUltima(slug: string): Promise<UltimaApi | null> {
  try {
    return await pedirJson<UltimaApi>(`/api/releases/latest?plugin=${encodeURIComponent(slug)}&os=win-x64`);
  } catch {
    console.warn('[navegador] sin release publicado para', slug);
    return null;
  }
}

async function cargarVersiones(estado: EstadoVst): Promise<void> {
  const descargables = FICHAS.filter((f) => f.descargable);
  await Promise.all(descargables.map(async (ficha) => {
    const ultima = await pedirUltima(ficha.slug);
    if (estado.destruida) return;
    estado.versiones.set(ficha.slug, versionDe(ultima));
  }));
  if (estado.destruida) return;
  estado.versionesListas = true;
  pintarDock(estado);
}

function mostrarSinWebgl(estado: EstadoVst): void {
  estado.lienzo.hidden = true;
  estado.cargando.className = 'pagina-vst__aviso';
  estado.cargando.textContent = `WANDORI.US // ${(FICHAS[estado.indice] ?? FICHAS[0]).nombre} · Este navegador no tiene WebGL`;
}

function montarEscena(estado: EstadoVst): void {
  if (estado.destruida) return;
  try {
    const escena3d = crearEscenaWandorius(THREE, OrbitControls, {
      canvas: estado.lienzo,
      catalogo: CATALOGO,
      bancoAudio: estado.bancoAudio,
      raiz: estado.raiz,
      alCambiarVst: (_meta: ItemCatalogoVst, i: number) => {
        estado.indice = i;
        pintarDock(estado);
      },
    });
    estado.escena3d = escena3d;
    estado.configurador.enlazarEscena(escena3d);
    estado.cargando.remove();
  } catch (err) {
    console.warn('[navegador] no se pudo montar la escena 3D', err);
    mostrarSinWebgl(estado);
  }
}

function arrancarEscena(estado: EstadoVst): void {
  const arrancar = (): void => {
    if (estado.destruida) return;
    requestAnimationFrame(() => montarEscena(estado));
  };
  if (document.fonts && typeof document.fonts.ready?.then === 'function') {
    void document.fonts.ready.then(arrancar, arrancar);
  } else {
    arrancar();
  }
}

function enlazarEventos(estado: EstadoVst): void {
  const desbloquear = (): void => { estado.bancoAudio.precargar(); };
  estado.raiz.addEventListener('pointerdown', desbloquear, { once: true });
  estado.raiz.addEventListener('keydown', desbloquear, { once: true });
  estado.flechaAnt.addEventListener('click', () => estado.escena3d?.anterior());
  estado.flechaSig.addEventListener('click', () => estado.escena3d?.siguiente());
  estado.botonDescargar.addEventListener('click', () => {
    const slug = (FICHAS[estado.indice] ?? FICHAS[0]).slug;
    if (estado.versiones.get(slug)) intentarDescarga(estado, slug);
  });
}

export function montarPaginaVst(contenedor: HTMLElement, opciones: { signal?: AbortSignal } = {}): VistaPagina {
  const estado: EstadoVst = {
    ...crearNodos(),
    versiones: new Map(),
    bancoAudio: crearBancoAudio(),
    indice: 0,
    escena3d: null,
    versionesListas: false,
    destruida: false,
  };
  contenedor.appendChild(estado.raiz);
  enlazarEventos(estado);

  const dejarAuth = authStore.subscribeSimple(() => {
    if (!estado.destruida) pintarDock(estado);
  });

  const destroy = (): void => {
    if (estado.destruida) return;
    estado.destruida = true;
    dejarAuth();
    opciones.signal?.removeEventListener('abort', destroy);
    estado.configurador.destroy();
    estado.escena3d?.destruir();
    estado.escena3d = null;
    estado.raiz.remove();
  };
  opciones.signal?.addEventListener('abort', destroy, { once: true });

  pintarDock(estado);
  void cargarVersiones(estado);
  arrancarEscena(estado);

  return { destroy };
}
