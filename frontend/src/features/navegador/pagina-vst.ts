/* wandori.os — Navegador · página «Todos los VST» (wandori.us/vst)
 * VIS-2026-12-28: las fichas salen de /api/plugins (admin en modo
 * visibilidad con los hidden atenuados y menu contextual); el mapa de
 * presentacion por slug conserva imagen y pista. El escenario 3D se retiro
 * de la pagina (el codigo queda en escena3d/, sin cargarse). */
import { createEl } from '../../utils/dom';
import { ApiError, generatedFetcher, unwrapGeneratedResponse, type GeneratedResponse } from '../../api/client';
import { authStore } from '../../store';
import { getAdminPlugins, type PluginAdmin } from '../visibility/api';
import { aplicarAtributosVisibilidad, limpiarVisibilidad } from '../visibility/insignia';
import { abrirMenuVisibilidad } from '../visibility/menu';
import { esAdminActual, modoVisibilidadStore, suscribirVisibilidad } from '../visibility/store';
import type { EstadoVisibilidad } from '../visibility/registro';
import './pagina-vst.css';

export interface VistaPagina {
  destroy(): void;
}

interface Presentacion {
  readonly nombre: string;
  readonly pista: string;
  readonly imagen?: string;
}

/* Presentacion por slug (imagen y pista); el nombre/pista de respaldo sale
 * de /api/plugins. */
const PRESENTACION: Readonly<Record<string, Presentacion>> = {
  gramo: { nombre: 'GRAMO', pista: 'INSTRUMENTO GRANULAR', imagen: '/imagenes/synth2.jpg' },
  replica: { nombre: 'REPLICA', pista: 'SINTETIZADOR ADITIVO', imagen: '/imagenes/synth1nueva.jpg' },
  separador: { nombre: 'SEPARADOR', pista: 'SEPARACIÓN DE PISTAS' },
  pulso: { nombre: 'PULSO', pista: 'SECUENCIADOR Y SAMPLER' },
};

interface Ficha {
  readonly slug: string;
  readonly nombre: string;
  readonly pista: string;
  readonly imagen?: string;
  readonly estado: EstadoVisibilidad;
}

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
  readonly dock: HTMLDivElement;
}

interface EstadoVst extends Nodos {
  fichas: Ficha[];
  readonly versiones: Map<string, VersionPublicada | null>;
  indice: number;
  versionesListas: boolean;
  destruida: boolean;
  secuencia: number;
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
  const imagenNombre = createEl('span', { className: 'pagina-vst__imagen-nombre', textContent: '' });
  const imagen = createEl(
    'div',
    { className: 'pagina-vst__imagen', role: 'img' },
    imagenFoto,
    imagenNombre,
    createEl('span', { className: 'pagina-vst__imagen-aviso', textContent: 'Imagen próximamente' }),
  );
  imagen.tabIndex = 0;
  const escena = createEl('div', { className: 'pagina-vst__escena' });

  const flechaAnt = crearFlecha('‹', 'Instrumento anterior');
  const flechaSig = crearFlecha('›', 'Instrumento siguiente');
  const nombreDock = createEl('span', { className: 'vst-dock__nombre', textContent: '' });
  const indiceDock = createEl('span', { className: 'vst-dock__indice' });
  const centroDock = createEl('div', { className: 'vst-dock__centro' }, nombreDock, indiceDock);
  const botonDescargar = createEl('button', { type: 'button', className: 'vst-dock__descargar', textContent: 'Descargar' });
  const dock = createEl('div', { className: 'vst-dock', role: 'region' }, flechaAnt, centroDock, botonDescargar, flechaSig);
  dock.setAttribute('aria-label', 'Selector de instrumento');
  const pista = createEl('p', { className: 'pagina-vst__pista', textContent: '' });
  const pie = createEl('footer', { className: 'pagina-vst__pie' }, dock, pista);

  /* La imagen va a fondo completo de la página, bajo cabecera y dock. */
  raiz.append(imagen, nav, escena, pie);
  return { raiz, imagen, imagenFoto, imagenNombre, flechaAnt, flechaSig, botonDescargar, nombreDock, indiceDock, pista, dock };
}

function abrirCuenta(): void {
  void import('../runtime/session/route-app-adapter')
    .then((m) => m.openAppWindow('account'))
    .catch((err: unknown) => console.warn('[navegador] no se pudo abrir la cuenta', err));
}

function fichaActual(estado: EstadoVst): Ficha | undefined {
  return estado.fichas[estado.indice] ?? estado.fichas[0];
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
  const ficha = estado.fichas.find((f) => f.slug === slug) ?? estado.fichas[0];
  const nombre = ficha?.nombre ?? slug.toUpperCase();
  const { createModal } = await import('../../components/ui/dialogos/modal');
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
  const modal = createModal({ titulo: 'Descargar ' + nombre, contenido: caja, ancho: '440px' });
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
  const ficha = fichaActual(estado);
  if (!ficha) {
    estado.nombreDock.textContent = 'Sin instrumentos';
    estado.indiceDock.textContent = '00/00';
    estado.pista.textContent = '';
    estado.botonDescargar.disabled = true;
    estado.botonDescargar.textContent = 'Descargar';
    estado.flechaAnt.disabled = true;
    estado.flechaSig.disabled = true;
    return;
  }
  estado.nombreDock.textContent = ficha.nombre;
  estado.indiceDock.textContent = state2(estado.indice + 1) + '/' + state2(estado.fichas.length);
  estado.pista.textContent = ficha.pista;
  const version = estado.versiones.get(ficha.slug) ?? null;
  const privado = ficha.estado === 'privado';
  estado.botonDescargar.disabled = !version || privado;
  if (privado) {
    estado.botonDescargar.textContent = version ? 'Descargar v' + version.version : 'Privado';
    estado.botonDescargar.title = 'Privado: solo la administradora lo ve en el catálogo';
  } else if (version) {
    estado.botonDescargar.textContent = 'Descargar v' + version.version;
    estado.botonDescargar.title = authStore.get().isAuthenticated
      ? 'Descarga el instalador para Windows'
      : 'Entra en tu cuenta para descargar';
  } else {
    estado.botonDescargar.textContent = estado.versionesListas ? 'Próximamente' : 'Descargar';
    estado.botonDescargar.title = estado.versionesListas ? 'Aún no hay instalador publicado' : 'Consultando descargas…';
  }
  estado.flechaAnt.disabled = estado.fichas.length < 2;
  estado.flechaSig.disabled = estado.fichas.length < 2;
}

function state2(n: number): string {
  return String(n).padStart(2, '0');
}

function versionDe(ultima: UltimaApi | null): VersionPublicada | null {
  const id = ultima?.artifact?.id;
  if (!ultima || !id) return null;
  return {
    version: ultima.latest_version,
    url: '/api/plugins/downloads/' + encodeURIComponent(id),
    archivo: ultima.artifact?.filename ?? '',
  };
}

async function pedirUltima(slug: string): Promise<UltimaApi | null> {
  try {
    return await pedirJson<UltimaApi>('/api/releases/latest?plugin=' + encodeURIComponent(slug) + '&os=win-x64');
  } catch (error) {
    /* Sin release publicado la API responde 404; la ficha queda «Próximamente». */
    if (!(error instanceof ApiError && error.status === 404)) {
      console.warn('[navegador] no se pudo leer la última versión de', slug, error);
    }
    return null;
  }
}

function fichaDePlugin(plugin: PluginAdmin): Ficha {
  const pres = PRESENTACION[plugin.slug];
  return {
    slug: plugin.slug,
    nombre: pres?.nombre ?? plugin.name.toUpperCase(),
    pista: pres?.pista ?? (plugin.tagline_es || '').toUpperCase(),
    imagen: pres?.imagen,
    estado: plugin.status === 'hidden' ? 'privado' : 'publico',
  };
}

async function cargarFichas(): Promise<Ficha[]> {
  const modo = esAdminActual() && modoVisibilidadStore.get();
  let plugins: readonly PluginAdmin[];
  if (modo) {
    plugins = await getAdminPlugins();
  } else {
    const respuesta = await pedirJson<{ plugins: PluginAdmin[] }>('/api/plugins');
    plugins = respuesta.plugins ?? [];
  }
  return plugins.map(fichaDePlugin);
}

async function cargarVersiones(estado: EstadoVst): Promise<void> {
  const fichas = estado.fichas;
  await Promise.all(fichas.map(async (ficha) => {
    if (estado.versiones.has(ficha.slug)) return;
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
  const ficha = fichaActual(estado);
  if (!ficha) {
    estado.imagenNombre.textContent = '';
    estado.imagen.setAttribute('aria-label', 'Sin instrumentos');
    estado.imagenFoto.hidden = true;
    estado.imagen.classList.remove('pagina-vst__imagen--con-foto');
    limpiarVisibilidad(estado.imagen);
    return;
  }
  estado.imagenNombre.textContent = ficha.nombre;
  estado.imagen.setAttribute('aria-label', 'Imagen de ' + ficha.nombre);
  if (ficha.imagen) {
    estado.imagenFoto.src = ficha.imagen;
    estado.imagenFoto.hidden = false;
    estado.imagen.classList.add('pagina-vst__imagen--con-foto');
  } else {
    estado.imagenFoto.hidden = true;
    estado.imagen.classList.remove('pagina-vst__imagen--con-foto');
  }
  if (modoVisibilidadStore.get() && esAdminActual()) {
    aplicarAtributosVisibilidad(estado.imagen, 'plugin', ficha.slug, ficha.estado);
  } else {
    limpiarVisibilidad(estado.imagen);
  }
}

function cambiarInstrumento(estado: EstadoVst, delta: number): void {
  if (estado.fichas.length === 0) return;
  estado.indice = (estado.indice + delta + estado.fichas.length) % estado.fichas.length;
  pintarImagen(estado);
  pintarDock(estado);
}

function abrirMenuDeFicha(estado: EstadoVst, evento: MouseEvent): void {
  if (!(esAdminActual() && modoVisibilidadStore.get())) return;
  const ficha = fichaActual(estado);
  if (!ficha) return;
  abrirMenuVisibilidad({
    kind: 'plugin',
    key: ficha.slug,
    title: ficha.nombre,
    estado: ficha.estado,
    esPublico: ficha.estado === 'publico',
  }, evento);
}

function enlazarEventos(estado: EstadoVst): void {
  estado.flechaAnt.addEventListener('click', () => cambiarInstrumento(estado, -1));
  estado.flechaSig.addEventListener('click', () => cambiarInstrumento(estado, 1));
  estado.botonDescargar.addEventListener('click', () => {
    const ficha = fichaActual(estado);
    if (ficha && estado.versiones.get(ficha.slug) && ficha.estado !== 'privado') {
      void decidirDescarga(estado, ficha.slug);
    }
  });
  estado.imagen.addEventListener('contextmenu', (e) => abrirMenuDeFicha(estado, e));
  estado.imagen.addEventListener('keydown', (e) => {
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      const r = estado.imagen.getBoundingClientRect();
      abrirMenuDeFicha(estado, new MouseEvent('contextmenu', { clientX: r.left + 8, clientY: r.top + 8 }));
      e.preventDefault();
    }
  });
}

async function recargarCatalogo(estado: EstadoVst): Promise<void> {
  const seq = ++estado.secuencia;
  try {
    const fichas = await cargarFichas();
    if (estado.destruida || seq !== estado.secuencia) return;
    const actualSlug = fichaActual(estado)?.slug;
    estado.fichas = fichas;
    estado.indice = Math.max(0, fichas.findIndex((f) => f.slug === actualSlug));
    estado.versionesListas = estado.versiones.size > 0;
    pintarImagen(estado);
    pintarDock(estado);
    await cargarVersiones(estado);
  } catch (error) {
    console.warn('[navegador] no se pudo cargar el catálogo de plugins', error);
    if (!estado.destruida && seq === estado.secuencia) {
      pintarImagen(estado);
      pintarDock(estado);
    }
  }
}

export function montarPaginaVst(contenedor: HTMLElement, opciones: { signal?: AbortSignal } = {}): VistaPagina {
  const estado: EstadoVst = {
    ...crearNodos(),
    fichas: [],
    versiones: new Map(),
    indice: 0,
    versionesListas: false,
    destruida: false,
    secuencia: 0,
  };
  contenedor.appendChild(estado.raiz);
  enlazarEventos(estado);

  const dejarAuth = authStore.subscribeSimple(() => {
    if (!estado.destruida) pintarDock(estado);
  });
  const dejarVisibilidad = suscribirVisibilidad(() => {
    if (!estado.destruida) void recargarCatalogo(estado);
  });

  const destroy = (): void => {
    if (estado.destruida) return;
    estado.destruida = true;
    dejarAuth();
    dejarVisibilidad();
    opciones.signal?.removeEventListener('abort', destroy);
    estado.raiz.remove();
  };
  opciones.signal?.addEventListener('abort', destroy, { once: true });

  pintarImagen(estado);
  pintarDock(estado);
  void recargarCatalogo(estado);

  return { destroy };
}
