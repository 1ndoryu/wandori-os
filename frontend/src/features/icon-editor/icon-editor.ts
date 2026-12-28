/* wandori.os — Editor de iconos Mac 1-Bit (programa del OS)
 * Minimalista: lista del catálogo a la izquierda y rejilla de píxeles a
 * la derecha. Clic alterna tinta; mayús+clic alterna fondo. Guardar
 * persiste el override en localStorage (icon-editor-store); restablecer
 * copia la matriz desde el snapshot de defaults guardado al abrir. */

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Save, Trash2, Undo2 } from 'lucide';
import { createEl } from '../../utils/dom';
import { crearIcono, svgMac1Bit } from '../../components/ui/icons/crear-icono';
import {
  asegurarDefaultsGuardados,
  estaEditado,
  guardarEdicion,
  idsDelCatalogo,
  matrizAVariante,
  matrizEfectiva,
  restablecerIcono,
  restablecerTodos,
  type VarianteIcono,
} from '../../components/ui/icons/icon-editor-store';
import './icon-editor.css';

function claseCelda(caracter: string): string {
  return caracter === '#' ? 'icon-editor-celda icon-editor-celda--tinta'
    : caracter === 'W' ? 'icon-editor-celda icon-editor-celda--fondo'
    : 'icon-editor-celda';
}

/** Celda-botón de la rejilla: clic alterna tinta; Mayús+clic, fondo. */
function crearCeldaRejilla(
  x: number,
  y: number,
  caracter: string,
  alAlternar: (x: number, y: number, conMayus: boolean) => void,
): HTMLButtonElement {
  const celda = createEl('button', {
    type: 'button',
    className: claseCelda(caracter),
    'aria-label': `${x},${y}`,
  });
  celda.dataset.x = String(x);
  celda.dataset.y = String(y);
  celda.addEventListener('click', (evento) => alAlternar(x, y, evento.shiftKey));
  return celda;
}

export function renderIconEditor(): { element: HTMLElement } {
  asegurarDefaultsGuardados();

  let seleccionado = 'Folder';
  let variante: VarianteIcono = 'v16';
  let celdas: string[][] = [];

  const buscador = createEl('input', { type: 'search', className: 'icon-editor-buscador', placeholder: 'Buscar icono…' });
  const lista = createEl('div', { className: 'icon-editor-lista' });
  const nombre = createEl('div', { className: 'icon-editor-nombre' });
  const estado = createEl('span', { className: 'icon-editor-estado' });
  const boton16 = createEl('button', { type: 'button', className: 'icon-editor-boton', textContent: '16' });
  const boton24 = createEl('button', { type: 'button', className: 'icon-editor-boton', textContent: '24' });
  const vista = createEl('div', { className: 'icon-editor-vista' });
  const rejilla = createEl('div', { className: 'icon-editor-rejilla' });
  /* Botones solo icono junto al lienzo (2026-12-25): el título va en
   * title/aria-label, como el resto de botones-icono del OS. */
  const botonIcono = (icono: Parameters<typeof crearIcono>[0], titulo: string): HTMLButtonElement => {
    const boton = createEl('button', { type: 'button', className: 'icon-editor-boton-icono', 'aria-label': titulo, title: titulo });
    boton.appendChild(crearIcono(icono, 16));
    return boton;
  };
  const botonGuardar = botonIcono(Save, 'Guardar');
  const botonRestablecer = botonIcono(Undo2, 'Restablecer este icono');
  const botonTodos = botonIcono(Trash2, 'Restablecer todos los iconos');
  const botonArriba = botonIcono(ArrowUp, 'Mover píxeles arriba');
  const botonAbajo = botonIcono(ArrowDown, 'Mover píxeles abajo');
  const botonIzquierda = botonIcono(ArrowLeft, 'Mover píxeles a la izquierda');
  const botonDerecha = botonIcono(ArrowRight, 'Mover píxeles a la derecha');

  const lado = (): number => (variante === 'v16' ? 16 : 24);
  const filas = (): string[] => celdas.map((fila) => fila.join(''));

  function cargarBorrador(): void {
    celdas = matrizEfectiva(seleccionado, variante).map((fila) => fila.split(''));
  }

  function pintarVista(): void {
    vista.replaceChildren(svgMac1Bit(matrizAVariante(filas()), 56));
  }

  function pintarRejilla(): void {
    rejilla.replaceChildren();
    rejilla.style.setProperty('--lado', String(lado()));
    celdas.forEach((fila, y) => {
      fila.forEach((caracter, x) => {
        rejilla.appendChild(crearCeldaRejilla(x, y, caracter, alternar));
      });
    });
  }

  function alternar(x: number, y: number, conMayus: boolean): void {
    const objetivo = conMayus ? 'W' : '#';
    celdas[y][x] = celdas[y][x] === objetivo ? '.' : objetivo;
    const celda = rejilla.querySelector<HTMLElement>(`[data-x="${x}"][data-y="${y}"]`);
    if (celda) celda.className = claseCelda(celdas[y][x]);
    pintarVista();
  }

  function pintarCabecera(): void {
    nombre.textContent = seleccionado;
    estado.textContent = estaEditado(seleccionado) ? 'editado' : '';
    boton16.classList.toggle('activo', variante === 'v16');
    boton24.classList.toggle('activo', variante === 'v24');
  }

  function pintarLista(): void {
    lista.replaceChildren();
    const filtro = buscador.value.trim().toLowerCase();
    for (const id of idsDelCatalogo()) {
      if (filtro && !id.toLowerCase().includes(filtro)) continue;
      const item = createEl('button', {
        type: 'button',
        className: id === seleccionado ? 'icon-editor-item activo' : 'icon-editor-item',
      });
      item.appendChild(svgMac1Bit(matrizAVariante(matrizEfectiva(id, 'v16')), 16));
      item.appendChild(createEl('span', { textContent: id }));
      if (estaEditado(id)) item.appendChild(createEl('span', { className: 'icon-editor-punto' }));
      item.addEventListener('click', () => seleccionar(id));
      lista.appendChild(item);
    }
  }

  function pintarTodo(): void {
    pintarCabecera();
    pintarRejilla();
    pintarVista();
    pintarLista();
  }

  function seleccionar(id: string): void {
    seleccionado = id;
    cargarBorrador();
    pintarTodo();
  }

  boton16.addEventListener('click', () => { variante = 'v16'; cargarBorrador(); pintarTodo(); });
  boton24.addEventListener('click', () => { variante = 'v24'; cargarBorrador(); pintarTodo(); });
  botonGuardar.addEventListener('click', () => {
    guardarEdicion(seleccionado, variante, filas());
    pintarCabecera();
    pintarLista();
  });
  botonRestablecer.addEventListener('click', () => {
    restablecerIcono(seleccionado);
    cargarBorrador();
    pintarTodo();
  });
  botonTodos.addEventListener('click', () => {
    if (window.confirm('Restablecer todos los iconos a sus valores por defecto?')) {
      restablecerTodos();
      cargarBorrador();
      pintarTodo();
    }
  });

  /* Desplaza todos los píxeles (tinta y fondo) un paso; lo que sale
   * por un borde se pierde. Sirve para centrar el dibujo en la rejilla. */
  function desplazar(dx: number, dy: number): void {
    const total = lado();
    const nuevas: string[][] = Array.from({ length: total }, () => Array<string>(total).fill('.'));
    celdas.forEach((fila, y) => fila.forEach((caracter, x) => {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < total && ny >= 0 && ny < total) nuevas[ny][nx] = caracter;
    }));
    celdas = nuevas;
    pintarRejilla();
    pintarVista();
  }
  botonArriba.addEventListener('click', () => desplazar(0, -1));
  botonAbajo.addEventListener('click', () => desplazar(0, 1));
  botonIzquierda.addEventListener('click', () => desplazar(-1, 0));
  botonDerecha.addEventListener('click', () => desplazar(1, 0));

  const columna = createEl('div', { className: 'icon-editor-columna' });
  const filaTamano = createEl('div', { className: 'icon-editor-fila' }, boton16, boton24, estado);
  const padMover = createEl('div', { className: 'icon-editor-mover' },
    createEl('span'), botonArriba, createEl('span'),
    botonIzquierda, createEl('span'), botonDerecha,
    createEl('span'), botonAbajo, createEl('span'));
  const rail = createEl('div', { className: 'icon-editor-rail' }, botonGuardar, botonRestablecer, botonTodos, padMover);
  const lienzo = createEl('div', { className: 'icon-editor-lienzo' }, rejilla, rail);
  const ayuda = createEl('p', {
    className: 'icon-editor-ayuda',
    textContent: 'Clic: tinta · Mayús+clic: fondo · Las flechas mueven todos los píxeles. Con cuenta, los cambios se guardan en tu cuenta; sin cuenta, solo en este navegador.',
  });
  columna.append(nombre, filaTamano, vista, lienzo, ayuda);

  buscador.addEventListener('input', () => pintarLista());
  const listaColumna = createEl('div', { className: 'icon-editor-lista-columna' }, buscador, lista);
  const raiz = createEl('div', { className: 'icon-editor' }, listaColumna, columna);
  seleccionar('Folder');
  return { element: raiz };
}
