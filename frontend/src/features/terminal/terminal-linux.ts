/* wandori.os — Terminal Linux (unkernel)
 * Consola Linux real en el navegador: kernel wasm (worker, 1 CPU, sin
 * SharedArrayBuffer) + imagen Alpine autoalojada en /linux/alpine.erofs.
 * POC UNK-2026-12-24: red solo via forwarder vsock del guest al relay
 * /api/llm-relay (F4); disco persistente todavia no (F5 del plan).
 * JSPI se comprueba ANTES de importar unkernel/xterm: sin soporte no se
 * descarga nada. */
import { createEl } from '../../utils/dom';
import type { MountedView, RenderContext } from '../../core/lifecycle';
/* La CSS de xterm es obligatoria: sin ella el textarea interno queda en
 * flujo y empuja las filas ~41px, cortando las ultimas bajo el borde. */
import '@xterm/xterm/css/xterm.css';
import './terminal-linux.css';
import { resolveTheme, themeStore } from '../runtime/sync/theme-store';
import { paletaTerminal } from './terminal-tema';
import type { Terminal } from '@xterm/xterm';
import type { FitAddon } from '@xterm/addon-fit';

const ALPINE_URL = '/linux/alpine.erofs';
const GLORY_URL = '/linux/glory-harness';
const FORWARDER_URL = '/linux/vsock-forwarder';
const PUERTO_VSOCK = 18081;
/* Topes de espera: el relay LLM puede tardar decenas de segundos (generacion
 * completa); los estaticos del guest son ficheros locales y no deben colgar la consola. */
const ESPERA_RELAY_MS = 120_000;
const ESPERA_DESCARGA_MS = 30_000;

/* Guest sin red directa: glory llama al forwarder local (127.0.0.1:18080) por
 * HTTP plano y el host lo traduce por vsock al relay mismo-origen
 * /api/llm-relay (allowlist en el backend). fetchRoutes no sirve: solo
 * acepta GET/HEAD (verificado en su codigo: bad(405)). */
const ENTORNO_GUEST = [
  'GLORY_URL_DEEPSEEK=http://127.0.0.1:18080/deepseek/chat/completions',
  'GLORY_URL_GROQ=http://127.0.0.1:18080/groq/chat/completions',
  'GLORY_URL_CEREBRAS=http://127.0.0.1:18080/cerebras/chat/completions',
  'GLORY_URL_COMMANDCODE=http://127.0.0.1:18080/commandcode/chat/completions',
  'GLORY_URL_OPENCODE_GO=http://127.0.0.1:18080/opencode-go/chat/completions',
].join('\n') + '\n';

type ConexionVsock = {
  readonly readable: ReadableStream<Uint8Array>;
  readonly writable: WritableStream<Uint8Array | string>;
  close(): void;
  reset(): void;
};

async function leerTodo(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const lector = stream.getReader();
  const partes: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    if (value) partes.push(value);
  }
  const total = partes.reduce((n, p) => n + p.length, 0);
  const salida = new Uint8Array(total);
  let desplazamiento = 0;
  for (const parte of partes) {
    salida.set(parte, desplazamiento);
    desplazamiento += parte.length;
  }
  return salida;
}

/* Atiende una peticion HTTP plano del forwarder: la reenvia al relay
 * mismo-origen (con la sesion del navegador, credentials include) y
 * devuelve la respuesta tal cual (estado, content-type y cuerpo). */
async function atenderRelay(conn: ConexionVsock): Promise<void> {
  try {
    const datos = await leerTodo(conn.readable);
    let finCabecera = -1;
    for (let i = 0; i + 3 < datos.length; i++) {
      if (datos[i] === 13 && datos[i + 1] === 10 && datos[i + 2] === 13 && datos[i + 3] === 10) { finCabecera = i; break; }
    }
    if (finCabecera < 0) { conn.reset(); return; }
    const cabecera = new TextDecoder().decode(datos.subarray(0, finCabecera));
    const [linea, ...lineas] = cabecera.split('\r\n');
    const [metodo = 'POST', ruta = '/'] = linea.split(' ');
    const cabeceras = new Headers();
    for (const lineaCabecera of lineas) {
      const dos = lineaCabecera.indexOf(':');
      if (dos > 0) cabeceras.set(lineaCabecera.slice(0, dos).trim(), lineaCabecera.slice(dos + 1).trim());
    }
    cabeceras.delete('host');
    cabeceras.delete('content-length');
    const cuerpo = datos.subarray(finCabecera + 4);
    const respuesta = await fetch('/api/llm-relay' + ruta, {
      method: metodo,
      headers: cabeceras,
      credentials: 'include',
      signal: AbortSignal.timeout(ESPERA_RELAY_MS),
      body: metodo === 'GET' || metodo === 'HEAD' ? undefined : new Uint8Array(cuerpo),
    });
    const bytes = new Uint8Array(await respuesta.arrayBuffer());
    const tipo = respuesta.headers.get('content-type') ?? 'application/json';
    const escritor = conn.writable.getWriter();
    await escritor.write('HTTP/1.1 ' + respuesta.status + ' ' + (respuesta.statusText || 'OK') + '\r\nContent-Type: ' + tipo + '\r\nContent-Length: ' + bytes.length + '\r\nConnection: close\r\n\r\n');
    await escritor.write(bytes);
    await escritor.close();
    conn.close();
  } catch {
    conn.reset();
  }
}

/* Shift+digito en teclado ES: ! " · $ % & / ( ) = (en Windows Shift+7
 * es '/'); el xterm lo traduce con el mapa US y sale '&' en su lugar. */
const SHIFT_DIGITO_ES: Record<string, string> = {
  Digit1: '!', Digit2: '"', Digit3: '\u00B7', Digit4: '$', Digit5: '%',
  Digit6: '&', Digit7: '/', Digit8: '(', Digit9: ')', Digit0: '=',
};

/* AltGr (Ctrl+Alt) en teclado ES compone el caracter en el propio evento
 * (AltGr+7 = '/'): el xterm le antepondria ESC y al guest llegaria una
 * secuencia de escape en vez del caracter. Esos simbolos van tal cual;
 * Alt+letra/digito sigue pasando como ESC+tecla, como siempre. */
function manejarTeclaTerminal(e: KeyboardEvent, enviarAlGuest: ((data: string) => void) | undefined): boolean {
  if (!enviarAlGuest) return true;
  if (e.type === 'keydown' && e.shiftKey && !e.ctrlKey && !e.altKey) {
    const simboloEs = SHIFT_DIGITO_ES[e.code];
    if (simboloEs) {
      e.preventDefault();
      enviarAlGuest(simboloEs);
      return false;
    }
  }
  if (e.type === 'keydown' && e.altKey && e.key.length === 1 && !/[a-zA-Z0-9]/.test(e.key)) {
    e.preventDefault();
    enviarAlGuest(e.key);
    return false;
  }
  return true;
}

type MemoriaFs = InstanceType<typeof import('unkernel/web').MemoryFs>;
type Montajes = { readonly '/usr/local/bin': MemoriaFs };

/* Extras del guest: forwarder vsock (red del relay) y la prueba TUI de opencode.
 * Si alguno no esta, la consola arranca igual. */
async function anadirExtras(fs: MemoriaFs): Promise<void> {
  try {
    const respFwd = await fetch(FORWARDER_URL, { signal: AbortSignal.timeout(ESPERA_DESCARGA_MS) });
    if (respFwd.ok) {
      fs.writeFile('vsock-forwarder', new Uint8Array(await respFwd.arrayBuffer()), { mode: 0o755 });
    }
  } catch {
    /* sin forwarder la consola sigue; glory no tendra red */
  }
  /* TEMP PRUEBA TUI ajena (opencode): si el estatico existe, se monta al
   * lado de glory. Retirar tras la prueba; nunca en commit. */
  try {
    const respOc = await fetch('/linux/opencode', { signal: AbortSignal.timeout(ESPERA_DESCARGA_MS) });
    if (respOc.ok) fs.writeFile('opencode', new Uint8Array(await respOc.arrayBuffer()), { mode: 0o755 });
    for (const lib of ['libstdc++.so.6', 'libgcc_s.so.1']) {
      const respLib = await fetch('/linux/' + lib, { signal: AbortSignal.timeout(ESPERA_DESCARGA_MS) });
      if (respLib.ok) fs.writeFile(lib, new Uint8Array(await respLib.arrayBuffer()), { mode: 0o755 });
    }
  } catch {
    /* sin opencode la prueba no corre, pero la consola sigue */
  }
}

/* glory-harness aarch64-musl se monta en /usr/local/bin del guest (9p, solo lectura
 * logica): si la descarga o el montaje fallan, la consola arranca igual sin el. */
async function cargarMontajes(textoEstado: HTMLElement, MemoriaFs: typeof import('unkernel/web').MemoryFs): Promise<Montajes | undefined> {
  try {
    textoEstado.textContent = 'descargando glory-harness para el guest…';
    const respuesta = await fetch(GLORY_URL, { signal: AbortSignal.timeout(ESPERA_DESCARGA_MS) });
    if (!respuesta.ok) throw new Error('glory-harness no disponible (' + respuesta.status + ')');
    const bytes = new Uint8Array(await respuesta.arrayBuffer());
    const fs = new MemoriaFs();
    fs.writeFile('glory-harness', bytes, { mode: 0o755 });
    await anadirExtras(fs);
    return { '/usr/local/bin': fs };
  } catch (error) {
    console.warn('[terminal] sin glory-harness en el guest:', error);
    return undefined;
  }
}

/* FitAddon deja filas de mas (mide la celda mas fina que la real: caben menos filas de 17px que
 * las que calcula, y el prompt queda cortado bajo el borde). Se recorta a las que caben en la
 * caja real segun la altura de fila ya pintada. */
function ajustarTerminal(term: Terminal, fit: FitAddon, pantalla: HTMLElement, maquina: { resize(cols: number, rows: number): void }): void {
  try {
    fit.fit();
    const filaPintada = pantalla.querySelector('.xterm-rows > div');
    const altoFila = filaPintada ? filaPintada.getBoundingClientRect().height : 0;
    if (altoFila > 0) {
      const filasQueCaben = Math.max(1, Math.floor((pantalla.clientHeight - 16) / altoFila));
      if (term.rows > filasQueCaben) term.resize(term.cols, filasQueCaben);
    }
    maquina.resize(term.cols, term.rows);
    term.scrollToBottom();
  } catch {
    /* la maquina puede estar saliendo */
  }
}

function hayJspi(): boolean {
  const wa = (globalThis as unknown as { WebAssembly?: { Suspending?: unknown } }).WebAssembly;
  return typeof wa?.Suspending === 'function';
}

type Maquina = Awaited<ReturnType<(typeof import('unkernel/web'))['createKernel']>>;

/** Crea la terminal xterm con su paleta, el foco al clic y la tecla ES. */
function crearTerminal(
  pantalla: HTMLElement,
  Terminal: (typeof import('@xterm/xterm'))['Terminal'],
  FitAddon: (typeof import('@xterm/addon-fit'))['FitAddon'],
  alTecla: (e: KeyboardEvent) => boolean,
): { term: Terminal; fit: FitAddon } {
  const term = new Terminal({
    /* Bloque fijo con el caracter invertido: parpadeante no se ve donde se escribe. */
    cursorStyle: 'block',
    cursorBlink: false,
    scrollOnUserInput: true,
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    fontSize: 13,
    theme: paletaTerminal(resolveTheme(themeStore.get())),
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.attachCustomKeyEventHandler(alTecla);
  term.open(pantalla);
  fit.fit();
  term.focus();
  /* Clic en cualquier parte de la pantalla: foco a la terminal (sin foco el
   * teclado escribe en el OS y no en el guest, y el cursor se apaga). */
  pantalla.addEventListener('pointerdown', () => term.focus());
  return { term, fit };
}

/** Arranca el kernel con los modos de respaldo: disco persistente, montajes, Alpine y base. */
async function crearKernelConIntentos(
  ctx: RenderContext,
  montajes: Montajes | undefined,
  createKernel: (typeof import('unkernel/web'))['createKernel'],
): Promise<Maquina | undefined> {
  const opcionesBase = { cpus: 1 } as const;
  /* Disco persistente del guest (IndexedDB en browsers, kwdata/wdb): HOME y el
   * .env de glory viven ahi entre sesiones (F5). Sin el, todo era volátil. */
  const discoDatos = { kind: 'data', template: 'bundled', name: 'wandori-terminal' } as const;
  const intentos: Parameters<typeof createKernel>[0][] = [
    { ...opcionesBase, distro: ALPINE_URL, disks: [discoDatos], ...(montajes ? { mounts: montajes } : {}) },
    { ...opcionesBase, distro: ALPINE_URL, ...(montajes ? { mounts: montajes } : {}) },
    { ...opcionesBase, distro: ALPINE_URL },
    opcionesBase,
  ];
  for (const intento of intentos) {
    try {
      return await createKernel(intento);
    } catch {
      if (ctx.signal.aborted) break;
    }
  }
  return undefined;
}

/** Deja las URLs del relay en el entorno del guest (sin claves: esas van en
 * ~/.glory-harness.env escritas por la usuaria dentro de la consola). */
function prepararGuest(maquina: Maquina): void {
  const entornoEscapado = ENTORNO_GUEST.replace(/"/g, '\\"');
  /* Sin montar nada: el kernel ya monta wdb en /data al arrancar (log EXT4).
   * Reintentar el montaje de wda metia un aviso del kernel tras el prompt y
   * la entrada tecleada salia en la linea siguiente, no tras el prompt. */
  const setupGuest = 'sudo mkdir -p /data/home/.local/share/glory-harness 2>/dev/null; sudo chmod 755 /data 2>/dev/null; '
    + 'sudo mkdir -p /data/home/.local/share/glory-harness; sudo chown -R user:user /data/home 2>/dev/null; '
    + '[ -f /data/home/.glory-harness.env ] || printf %s "' + entornoEscapado + '" > /data/home/.glory-harness.env; '
    + 'grep -q "^GLORY_URL_DEEPSEEK=" /data/home/.glory-harness.env 2>/dev/null || printf %s "' + entornoEscapado + '" >> /data/home/.glory-harness.env; '
    + 'rm -rf ~/.local; ln -sfn /data/home/.local ~/.local; rm -f ~/.glory-harness.env; ln -sfn /data/home/.glory-harness.env ~/.glory-harness.env; '
    + 'nohup /usr/local/bin/vsock-forwarder >/tmp/vsock-forwarder.log 2>&1 &';
  void maquina.exec('sh', ['-c', setupGuest]).catch(() => undefined);
}

/** Filtra las lineas de banner del guest (#####..., =====..., ⇒⇒⇒...): una
 * parcial de solo almohadillas se retiene hasta su salto; el resto pasa al momento. */
function crearFiltroBanner(): (bytes: Uint8Array) => string {
  const decodificador = new TextDecoder();
  let restoBanner = '';
  return (bytes: Uint8Array): string => {
    const texto = restoBanner + decodificador.decode(bytes, { stream: true });
    restoBanner = '';
    const lineas = texto.split('\n');
    const parcial = lineas.pop() ?? '';
    let salida = '';
    for (const linea of lineas) {
      if (!/^[=#\u21D2]{10,}\r?$/.test(linea)) salida += linea + '\n';
    }
    if (/^[=#\u21D2]{3,}\r?$/.test(parcial)) restoBanner = parcial;
    else salida += parcial;
    return salida;
  };
}

/** Repinta la paleta cuando cambia el tema del OS (data-tema cubre el modo system). */
function observarTema(term: Terminal): MutationObserver {
  const aplicarPaleta = (): void => {
    term.options.theme = paletaTerminal(resolveTheme(themeStore.get()));
  };
  const observadorTema = new MutationObserver(aplicarPaleta);
  observadorTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
  return observadorTema;
}

/** Arranca la consola y devuelve cómo pararla (o nada si se abortó antes). */
async function arrancarTerminal(ctx: RenderContext, textoEstado: HTMLElement, pantalla: HTMLElement): Promise<(() => void) | undefined> {
  if (!hayJspi()) {
    textoEstado.textContent = 'sin soporte';
    pantalla.appendChild(createEl('div', {
      className: 'terminal-linux__aviso',
      textContent: 'esta consola necesita un navegador con JSPI (Chrome o Edge 137 o superior). no se ha descargado nada.',
    }));
    return undefined;
  }
  const [{ Terminal }, { FitAddon }, { createKernel, MemoryFs }] = await Promise.all([
    import('@xterm/xterm'),
    import('@xterm/addon-fit'),
    import('unkernel/web'),
  ]);
  if (ctx.signal.aborted) return undefined;
  let enviarAlGuest: ((data: string) => void) | undefined;
  const { term, fit } = crearTerminal(pantalla, Terminal, FitAddon, (e) => manejarTeclaTerminal(e, enviarAlGuest));
  const montajes = await cargarMontajes(textoEstado, MemoryFs);
  if (ctx.signal.aborted) return undefined;
  const maquina = await crearKernelConIntentos(ctx, montajes, createKernel);
  if (!maquina) {
    if (ctx.signal.aborted) return undefined;
    throw new Error('ningun modo de arranque de la consola funciono');
  }
  if (ctx.signal.aborted) {
    void maquina.stop().catch(() => undefined);
    return undefined;
  }
  textoEstado.textContent = maquina.distro
    ? 'Linux aarch64 en el navegador (Alpine)' + (montajes ? ' · glory-harness listo en /usr/local/bin' : ' · escribe uname -a')
    : 'Linux aarch64 en el navegador (base integrada) · la imagen Alpine no esta disponible';
  const oyenteVsock = maquina.vsock?.listen(PUERTO_VSOCK, (conn) => { void atenderRelay(conn); });
  prepararGuest(maquina);
  const filtrarSalida = crearFiltroBanner();
  enviarAlGuest = (data) => {
    term.scrollToBottom();
    maquina.write(data);
  };
  const desuscribir = maquina.onOutput((bytes) => {
    /* El prompt ha de quedar a la vista: sin esto, la salida deja el cursor
     * 2-3 filas bajo el borde visible y se teclea fuera de pantalla. El
     * scroll va en el callback de write: antes de procesarse las lineas
     * nuevas aun no existen en el buffer y el salto no agarra. */
    term.write(filtrarSalida(bytes), () => term.scrollToBottom());
  });
  const alEscribir = term.onData((data) => {
    /* Al escribir, el prompt ha de verse: si el scroll interno subio a leer
     * historial, vuelve abajo en vez de teclear a ciegas fuera de pantalla. */
    term.scrollToBottom();
    maquina.write(data);
  });
  const ajustar = (): void => ajustarTerminal(term, fit, pantalla, maquina);
  ajustar();
  const observadorTema = observarTema(term);
  const observador = new ResizeObserver(ajustar);
  observador.observe(pantalla);
  void maquina.exited.then((salida) => {
    if (!ctx.signal.aborted) {
      textoEstado.textContent = 'sesion terminada (' + salida.code + (salida.kind ? ', ' + salida.kind : '') + ')';
    }
  }).catch(() => undefined);
  return () => {
    observador.disconnect();
    observadorTema.disconnect();
    oyenteVsock?.close();
    desuscribir();
    alEscribir.dispose();
    void maquina.stop().catch(() => undefined);
    term.dispose();
  };
}

/** Aviso de fallo de arranque en la propia pantalla (salvo si ya se abortó). */
function avisarFalloTerminal(ctx: RenderContext, textoEstado: HTMLElement, pantalla: HTMLElement, error: unknown): void {
  if (ctx.signal.aborted) return;
  textoEstado.textContent = 'no se pudo arrancar la consola';
  pantalla.appendChild(createEl('div', {
    className: 'terminal-linux__aviso',
    textContent: error instanceof Error ? error.message : String(error),
  }));
}

export function renderTerminalLinux(ctx: RenderContext): MountedView {
  const textoEstado = createEl('span', { textContent: 'arrancando Linux…' });
  /* Sin barra de estado ni boton de borrado en pantalla (peticion expresa).
   * textoEstado sigue recibiendo los mensajes, sin montarse en pantalla. */
  const estado = createEl('div', { className: 'terminal-linux__estado' });
  const pantalla = createEl('div', { className: 'terminal-linux__pantalla' });
  const elemento = createEl('div', { className: 'terminal-linux' }, estado, pantalla);

  let destruir = (): void => {};
  const alAbortar = (): void => destruir();
  ctx.signal.addEventListener('abort', alAbortar, { once: true });
  void arrancarTerminal(ctx, textoEstado, pantalla)
    .then((parar) => {
      if (parar) destruir = parar;
      if (ctx.signal.aborted) destruir();
    })
    .catch((error: unknown) => avisarFalloTerminal(ctx, textoEstado, pantalla, error));

  return {
    element: elemento,
    destroy: () => {
      ctx.signal.removeEventListener('abort', alAbortar);
      destruir();
    },
  };
}
