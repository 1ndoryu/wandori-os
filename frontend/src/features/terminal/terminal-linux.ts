/* wandori.os — Terminal Linux (unkernel)
 * Consola Linux real en el navegador: kernel wasm (worker, 1 CPU, sin
 * SharedArrayBuffer) + imagen Alpine autoalojada en /linux/alpine.erofs.
 * POC UNK-2026-12-24: sin red ni disco persistente todavia (F4/F5 del plan).
 * JSPI se comprueba ANTES de importar unkernel/xterm: sin soporte no se
 * descarga nada. */
import { createEl } from '../../utils/dom';
import type { MountedView, RenderContext } from '../../core/lifecycle';
import './terminal-linux.css';

const ALPINE_URL = '/linux/alpine.erofs';
const GLORY_URL = '/linux/glory-harness';

function hayJspi(): boolean {
  const wa = (globalThis as unknown as { WebAssembly?: { Suspending?: unknown } }).WebAssembly;
  return typeof wa?.Suspending === 'function';
}

export function renderTerminalLinux(ctx: RenderContext): MountedView {
  const estado = createEl('div', { className: 'terminal-linux__estado', textContent: 'arrancando Linux…' });
  const pantalla = createEl('div', { className: 'terminal-linux__pantalla' });
  const elemento = createEl('div', { className: 'terminal-linux' }, estado, pantalla);

  let destruir = (): void => {};
  const alAbortar = (): void => destruir();
  ctx.signal.addEventListener('abort', alAbortar, { once: true });

  void (async (): Promise<void> => {
    if (!hayJspi()) {
      estado.textContent = 'sin soporte';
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
      theme: { background: '#070707', foreground: '#e8e8e8', cursor: '#e8e8e8' },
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
      estado.textContent = 'descargando glory-harness para el guest…';
      const respuesta = await fetch(GLORY_URL);
      if (!respuesta.ok) throw new Error('glory-harness no disponible (' + respuesta.status + ')');
      const bytes = new Uint8Array(await respuesta.arrayBuffer());
      const fs = new MemoryFs();
      fs.writeFile('glory-harness', bytes, { mode: 0o755 });
      montajes = { '/usr/local/bin': fs };
    } catch {
      montajes = undefined;
    }
    if (ctx.signal.aborted) return;

    let vm: Awaited<ReturnType<typeof createKernel>> | undefined;
    const opcionesBase = { worker: true, shared: false, cpus: 1 } as const;
    try {
      vm = await createKernel({ ...opcionesBase, distro: ALPINE_URL, ...(montajes ? { mounts: montajes } : {}) });
    } catch {
      try {
        vm = await createKernel({ ...opcionesBase, distro: ALPINE_URL });
      } catch {
        if (ctx.signal.aborted) return;
        estado.textContent = 'la imagen Alpine no cargo; arranca la base integrada…';
        vm = await createKernel(opcionesBase);
      }
    }
    if (ctx.signal.aborted) {
      void vm.stop().catch(() => undefined);
      return;
    }

    const maquina = vm;
    estado.textContent = maquina.distro
      ? 'Linux aarch64 en el navegador (Alpine)' + (montajes ? ' · glory-harness listo en /usr/local/bin' : ' · escribe uname -a')
      : 'Linux aarch64 en el navegador (base integrada) · la imagen Alpine no esta disponible';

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
        estado.textContent = 'sesion terminada (' + salida.code + (salida.kind ? ', ' + salida.kind : '') + ')';
      }
    });

    destruir = (): void => {
      ctx.signal.removeEventListener('abort', alAbortar);
      observador.disconnect();
      desuscribir();
      alEscribir.dispose();
      void maquina.stop().catch(() => undefined);
      term.dispose();
    };
    if (ctx.signal.aborted) destruir();
  })().catch((error: unknown) => {
    if (!ctx.signal.aborted) {
      estado.textContent = 'no se pudo arrancar la consola';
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
