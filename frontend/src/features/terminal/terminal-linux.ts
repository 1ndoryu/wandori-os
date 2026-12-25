/* wandori.os — Terminal Linux (unkernel)
 * Consola Linux real en el navegador: kernel wasm (worker, 1 CPU, sin
 * SharedArrayBuffer) + imagen Alpine autoalojada en /linux/alpine.erofs.
 * POC UNK-2026-12-24: red solo via forwarder vsock del guest al relay
 * /api/llm-relay (F4); disco persistente todavia no (F5 del plan).
 * JSPI se comprueba ANTES de importar unkernel/xterm: sin soporte no se
 * descarga nada. */
import { createEl } from '../../utils/dom';
import type { MountedView, RenderContext } from '../../core/lifecycle';
import './terminal-linux.css';

const ALPINE_URL = '/linux/alpine.erofs';
const GLORY_URL = '/linux/glory-harness';
const FORWARDER_URL = '/linux/vsock-forwarder';
const PUERTO_VSOCK = 18081;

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
      body: metodo === 'GET' || metodo === 'HEAD' ? undefined : (cuerpo as unknown as BodyInit),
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

function hayJspi(): boolean {
  const wa = (globalThis as unknown as { WebAssembly?: { Suspending?: unknown } }).WebAssembly;
  return typeof wa?.Suspending === 'function';
}

export function renderTerminalLinux(ctx: RenderContext): MountedView {
  const textoEstado = createEl('span', { textContent: 'arrancando Linux…' });
  const botonBorrar = createEl('button', {
    className: 'terminal-linux__borrar',
    textContent: 'borrar datos del guest',
  });
  botonBorrar.addEventListener('click', async () => {
    try {
      const bases = await indexedDB.databases();
      for (const base of bases) {
        if (base.name && /kwdata|wandori-terminal|unkernel/.test(base.name)) indexedDB.deleteDatabase(base.name);
      }
      textoEstado.textContent = 'datos del guest borrados; cierra y reabre la consola';
    } catch {
      textoEstado.textContent = 'no se pudieron borrar los datos del guest';
    }
  });
  const estado = createEl('div', { className: 'terminal-linux__estado' }, textoEstado, botonBorrar);
  const pantalla = createEl('div', { className: 'terminal-linux__pantalla' });
  const elemento = createEl('div', { className: 'terminal-linux' }, estado, pantalla);

  let destruir = (): void => {};
  const alAbortar = (): void => destruir();
  ctx.signal.addEventListener('abort', alAbortar, { once: true });

  void (async (): Promise<void> => {
    if (!hayJspi()) {
      textoEstado.textContent = 'sin soporte';
      pantalla.appendChild(createEl('div', {
        className: 'terminal-linux__aviso',
        textContent: 'esta consola necesita un navegador con JSPI (Chrome o Edge 137 o superior). no se ha descargado nada.',
      }));
      return;
    }

    const [{ Terminal }, { FitAddon }, { createKernel, MemoryFs }] = await Promise.all([
      import('@xterm/xterm'),
      import('@xterm/addon-fit'),
      import('unkernel/web'),
    ]);
    if (ctx.signal.aborted) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: 13,
      theme: {
        background: '#ffffff',
        foreground: '#000000',
        cursor: '#000000',
        selectionBackground: 'rgba(0, 0, 0, 0.18)',
        black: '#000000',
        red: '#b00020',
        green: '#006600',
        yellow: '#8a5a00',
        blue: '#0000b0',
        magenta: '#900090',
        cyan: '#006b6b',
        white: '#707070',
        brightBlack: '#505050',
        brightRed: '#d00000',
        brightGreen: '#008000',
        brightYellow: '#a86e00',
        brightBlue: '#0000e0',
        brightMagenta: '#b000b0',
        brightCyan: '#008b8b',
        brightWhite: '#303030',
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(pantalla);
    fit.fit();
    term.focus();

    /* glory-harness aarch64-musl se monta en /usr/local/bin del guest (9p, solo lectura
     * logica): si la descarga o el montaje fallan, la consola arranca igual sin el. */
    let montajes: { readonly '/usr/local/bin': InstanceType<typeof MemoryFs> } | undefined;
    try {
      textoEstado.textContent = 'descargando glory-harness para el guest…';
      const respuesta = await fetch(GLORY_URL);
      if (!respuesta.ok) throw new Error('glory-harness no disponible (' + respuesta.status + ')');
      const bytes = new Uint8Array(await respuesta.arrayBuffer());
      const fs = new MemoryFs();
      fs.writeFile('glory-harness', bytes, { mode: 0o755 });
      try {
        const respFwd = await fetch(FORWARDER_URL);
        if (respFwd.ok) {
          fs.writeFile('vsock-forwarder', new Uint8Array(await respFwd.arrayBuffer()), { mode: 0o755 });
        }
      } catch {
        /* sin forwarder la consola sigue; glory no tendra red */
      }
      montajes = { '/usr/local/bin': fs };
    } catch {
      montajes = undefined;
    }
    if (ctx.signal.aborted) return;

    let vm: Awaited<ReturnType<typeof createKernel>> | undefined;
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
        vm = await createKernel(intento);
        break;
      } catch {
        if (ctx.signal.aborted) return;
      }
    }
    if (!vm) throw new Error('ningun modo de arranque de la consola funciono');
    if (ctx.signal.aborted) {
      void vm.stop().catch(() => undefined);
      return;
    }

    const maquina = vm;
    textoEstado.textContent = maquina.distro
      ? 'Linux aarch64 en el navegador (Alpine)' + (montajes ? ' · glory-harness listo en /usr/local/bin' : ' · escribe uname -a')
      : 'Linux aarch64 en el navegador (base integrada) · la imagen Alpine no esta disponible';

    /* Deja las URLs del relay en el entorno del guest (sin claves: esas van en
     * ~/.glory-harness.env escritas por la usuaria dentro de la consola). */
    const oyenteVsock = maquina.vsock?.listen(PUERTO_VSOCK, (conn) => { void atenderRelay(conn); });
    const entornoEscapado = ENTORNO_GUEST.replace(/"/g, '\\"');
    const setupGuest = 'sudo mkdir -p /data; sudo mount -t ext4 /dev/wdb /data 2>/dev/null || sudo mount -t ext4 /dev/wda /data 2>/dev/null; sudo chmod 777 /data 2>/dev/null; '
      + 'sudo mkdir -p /data/home/.local/share/glory-harness; sudo chown -R user:user /data/home 2>/dev/null; '
      + '[ -f /data/home/.glory-harness.env ] || printf %s "' + entornoEscapado + '" > /data/home/.glory-harness.env; '
      + 'grep -q "^GLORY_URL_DEEPSEEK=" /data/home/.glory-harness.env 2>/dev/null || printf %s "' + entornoEscapado + '" >> /data/home/.glory-harness.env; '
      + 'rm -rf ~/.local; ln -sfn /data/home/.local ~/.local; rm -f ~/.glory-harness.env; ln -sfn /data/home/.glory-harness.env ~/.glory-harness.env; '
      + 'nohup /usr/local/bin/vsock-forwarder >/tmp/vsock-forwarder.log 2>&1 &';
    void maquina.exec('sh', ['-c', setupGuest]).catch(() => undefined);

    const desuscribir = maquina.onOutput((bytes) => term.write(bytes));
    const alEscribir = term.onData((data) => maquina.write(data));

    const ajustar = (): void => {
      try {
        fit.fit();
        maquina.resize(term.cols, term.rows);
      } catch {
        /* la maquina puede estar saliendo */
      }
    };
    ajustar();

    const observador = new ResizeObserver(ajustar);
    observador.observe(pantalla);

    void maquina.exited.then((salida) => {
      if (!ctx.signal.aborted) {
        textoEstado.textContent = 'sesion terminada (' + salida.code + (salida.kind ? ', ' + salida.kind : '') + ')';
      }
    });

    destruir = (): void => {
      ctx.signal.removeEventListener('abort', alAbortar);
      observador.disconnect();
      oyenteVsock?.close();
      desuscribir();
      alEscribir.dispose();
      void maquina.stop().catch(() => undefined);
      term.dispose();
    };
    if (ctx.signal.aborted) destruir();
  })().catch((error: unknown) => {
    if (!ctx.signal.aborted) {
      textoEstado.textContent = 'no se pudo arrancar la consola';
      pantalla.appendChild(createEl('div', {
        className: 'terminal-linux__aviso',
        textContent: error instanceof Error ? error.message : String(error),
      }));
    }
  });

  return {
    element: elemento,
    destroy: () => {
      ctx.signal.removeEventListener('abort', alAbortar);
      destruir();
    },
  };
}
