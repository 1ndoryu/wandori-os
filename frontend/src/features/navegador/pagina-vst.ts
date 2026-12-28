/* wandori.os — Navegador · página «Todos los VST» (wandori.us/vst)
 * El escenario 3D se ha retirado de la página (el código queda en escena3d/,
 * sin cargarse): en el centro irá la imagen de cada instrumento y abajo el
 * dock con el botón de descarga del instalador que publica la API de
 * licencias (/api/releases/latest). */
import { createEl } from '../../utils/dom';
import { generatedFetcher, unwrapGeneratedResponse, type GeneratedResponse } from '../../api/client';
import { authStore } from '../../store';
import './pagina-vst.css';

export interface VistaPagina {
  destroy(): void;
}

interface Ficha {
  readonly slug: string;
  readonly nombre: string;
  readonly pista: string;
  /* Imagen a fondo completo del hueco central; sin ella se muestra el nombre. */
  readonly imagen?: string;
}

/* Mismo orden y textos que la portada antigua (primero Gramo, luego Réplica). */
const FICHAS: readonly Ficha[] = [
  {
    slug: 'gramo',
    nombre: 'GRAMO',
    pista: 'INSTRUMENTO GRANULAR',
    imagen: '/imagenes/synth2.jpg',
  },
  {
    slug: 'replica',
    nombre: 'REPLICA',
    pista: 'SINTETIZADOR ADITIVO',
    imagen: '/imagenes/synth1nueva.jpg',
  },
];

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
  readonly imagen: HTMLDivElement;
  readonly imagenFoto: HTMLImageElement;
  readonly imagenNombre: HTMLSpanElement;
  readonly flechaAnt: HTMLButtonElement;
  readonly flechaSig: HTMLButtonElement;
  readonly botonDescargar: HTMLButtonElement;
  readonly nombreDock: HTMLSpanElement;
  readonly indiceDock: HTMLSpanElement;
  readonly pista: HTMLParagraphElement;
}

interface EstadoVst extends Nodos {
  readonly versiones: Map<string, VersionPublicada | null>;
  indice: number;
  versionesListas: boolean;
  destruida: boolean;
}

async function pedirJson<T>(ruta: string): Promise<T> {
  const respuesta = await generatedFetcher<GeneratedResponse<T>>(ruta);
  return unwrapGeneratedResponse<T>(respuesta, [200]);
}

async function postJson<T>(ruta: string, cuerpo: Record<string, unknown>): Promise<T> {
  const respuesta = await generatedFetcher<GeneratedResponse<T>>(ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  return unwrapGeneratedResponse<T>(respuesta, [200]);
}

interface Facturacion {
  readonly status: string;
  readonly trial_until: string | null;
  readonly trial_activa?: boolean;
}

function crearFlecha(texto: string, etiqueta: string): HTMLButtonElement {
  const boton = createEl('button', { type: 'button', className: 'vst-dock__flecha', textContent: texto });
  boton.setAttribute('aria-label', etiqueta);
  return boton;
}

function crearNodos(): Nodos {
  const raiz = createEl('div', { className: 'pagina-vst' });
  raiz.tabIndex = -1;
  const nav = createEl(
    'header',
    { className: 'pagina-vst__nav' },
    createEl('span', { className: 'pagina-vst__marca' },
      createEl('span', { className: 'pagina-vst__marca-cuadro', 'aria-hidden': 'true' }),
      createEl('span', { textContent: 'WANDORI.US' }),
    ),
  );
  const imagenFoto = document.createElement('img');
  imagenFoto.className = 'pagina-vst__fondo';
  imagenFoto.alt = '';
  imagenFoto.hidden = true;
  const imagenNombre = createEl('span', { className: 'pagina-vst__imagen-nombre', textContent: FICHAS[0].nombre });
  const imagen = createEl(
    'div',
    { className: 'pagina-vst__imagen', role: 'img' },
    imagenFoto,
    imagenNombre,
    createEl('span', { className: 'pagina-vst__imagen-aviso', textContent: 'Imagen próximamente' }),
  );
  imagen.setAttribute('aria-label', `Imagen de ${FICHAS[0].nombre}`);
  const escena = createEl('div', { className: 'pagina-vst__escena' });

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

  /* La imagen va a fondo completo de la página, bajo cabecera y dock. */
  raiz.append(imagen, nav, escena, pie);
  return { raiz, imagen, imagenFoto, imagenNombre, flechaAnt, flechaSig, botonDescargar, nombreDock, indiceDock, pista };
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

/** Sin suscripción ni prueba vigente: modal con la salida gratuita (prueba de 30 días al activar en el equipo, sin tarjeta) o el pago en Stripe (checkout alojado: la tarjeta nunca toca esta página). */
async function abrirModalDescarga(estado: EstadoVst, slug: string, trialActiva = true): Promise<void> {
  const ficha = FICHAS.find((f) => f.slug === slug) ?? FICHAS[0];
  const { createModal } = await import('../../components/ui/modal');
  if (estado.destruida) return;
  const caja = createEl('div', { className: 'flex-columna gap-lg' });
  const texto = createEl('p', {
    textContent: trialActiva
      ? 'Descarga con la prueba gratuita de 30 días, sin tarjeta: la prueba empieza cuando activas el VST en tu equipo. O suscríbete ahora por 10 $/mes y entra en la página segura de Stripe a pagar con tu tarjeta.'
      : 'Suscríbete por 10 $/mes para descargar el VST y paga con tu tarjeta en la página segura de Stripe.',
  });
  const btnPrueba = createEl('button', { type: 'button', className: 'boton', textContent: 'descargar con prueba gratuita' });
  const btnStripe = createEl('button', { type: 'button', className: 'boton', textContent: 'suscribirse con stripe' });
  if (trialActiva) caja.append(texto, btnPrueba, btnStripe);
  else caja.append(texto, btnStripe);
  const modal = createModal({ titulo: 'Descargar ' + ficha.nombre, contenido: caja, ancho: '440px' });
  btnPrueba.addEventListener('click', () => {
    modal.close();
    intentarDescarga(estado, slug);
  });
  btnStripe.addEventListener('click', () => {
    btnStripe.disabled = true;
    void postJson<{ url: string }>('/api/billing/checkout', {})
      .then((r) => {
        window.location.href = r.url;
      })
      .catch(() => {
        btnStripe.disabled = false;
      });
  });
}

/** Con suscripción o prueba vigente descarga directo; sin ninguna, abre el modal. Sin sesión, a la cuenta. */
async function decidirDescarga(estado: EstadoVst, slug: string): Promise<void> {
  if (!authStore.get().isAuthenticated) {
    abrirCuenta();
    return;
  }
  let vigente = false;
  let trialActiva = true;
  try {
    const s = await pedirJson<Facturacion>('/api/billing/status');
    trialActiva = s.trial_activa !== false;
    vigente = s.status === 'active' || (s.trial_until !== null && Date.parse(s.trial_until) > Date.now());
  } catch {
    vigente = false;
  }
  if (estado.destruida) return;
  if (vigente) intentarDescarga(estado, slug);
  else void abrirModalDescarga(estado, slug, trialActiva);
}

function pintarDock(estado: EstadoVst): void {
  const ficha = FICHAS[estado.indice] ?? FICHAS[0];
  estado.nombreDock.textContent = ficha.nombre;
  estado.indiceDock.textContent = `${String(estado.indice + 1).padStart(2, '0')}/${String(FICHAS.length).padStart(2, '0')}`;
  estado.pista.textContent = ficha.pista;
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
    /* Sin release publicado la API responde 404; la ficha queda «Próximamente». */
    console.warn('[navegador] sin release publicado para', slug);
    return null;
  }
}

async function cargarVersiones(estado: EstadoVst): Promise<void> {
  await Promise.all(FICHAS.map(async (ficha) => {
    const ultima = await pedirUltima(ficha.slug);
    if (estado.destruida) return;
    estado.versiones.set(ficha.slug, versionDe(ultima));
  }));
  if (estado.destruida) return;
  estado.versionesListas = true;
  pintarDock(estado);
}

/* Hueco de la imagen del instrumento: sin 3D hasta que lleguen las imágenes. */
function pintarImagen(estado: EstadoVst): void {
  const ficha = FICHAS[estado.indice] ?? FICHAS[0];
  estado.imagenNombre.textContent = ficha.nombre;
  estado.imagen.setAttribute('aria-label', `Imagen de ${ficha.nombre}`);
  if (ficha.imagen) {
    estado.imagenFoto.src = ficha.imagen;
    estado.imagenFoto.hidden = false;
    estado.imagen.classList.add('pagina-vst__imagen--con-foto');
  } else {
    estado.imagenFoto.hidden = true;
    estado.imagen.classList.remove('pagina-vst__imagen--con-foto');
  }
}

function cambiarInstrumento(estado: EstadoVst, delta: number): void {
  estado.indice = (estado.indice + delta + FICHAS.length) % FICHAS.length;
  pintarImagen(estado);
  pintarDock(estado);
}

function enlazarEventos(estado: EstadoVst): void {
  estado.flechaAnt.addEventListener('click', () => cambiarInstrumento(estado, -1));
  estado.flechaSig.addEventListener('click', () => cambiarInstrumento(estado, 1));
  estado.botonDescargar.addEventListener('click', () => {
    const slug = (FICHAS[estado.indice] ?? FICHAS[0]).slug;
    if (estado.versiones.get(slug)) void decidirDescarga(estado, slug);
  });
}

export function montarPaginaVst(contenedor: HTMLElement, opciones: { signal?: AbortSignal } = {}): VistaPagina {
  const estado: EstadoVst = {
    ...crearNodos(),
    versiones: new Map(),
    indice: 0,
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
    estado.raiz.remove();
  };
  opciones.signal?.addEventListener('abort', destroy, { once: true });

  pintarImagen(estado);
  pintarDock(estado);
  void cargarVersiones(estado);

  return { destroy };
}
