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

/* Botones solo icono junto al lienzo (2026-12-25): el título va en
 * title/aria-label, como el resto de botones-icono del OS. */
function crearBotonIcono(icono: Parameters<typeof crearIcono>[0], titulo: string): HTMLButtonElement {
  const boton = createEl('button', { type: 'button', className: 'icon-editor-boton-icono', 'aria-label': titulo, title: titulo });
  boton.appendChild(crearIcono(icono, 16));
  return boton;
}

interface BotonesIconEditor {
  guardar: HTMLButtonElement;
  restablecer: HTMLButtonElement;
  todos: HTMLButtonElement;
  arriba: HTMLButtonElement;
  abajo: HTMLButtonElement;
  izquierda: HTMLButtonElement;
  derecha: HTMLButtonElement;
}

function crearBotonesIconEditor(): BotonesIconEditor {
  return {
    guardar: crearBotonIcono(Save, 'Guardar'),
    restablecer: crearBotonIcono(Undo2, 'Restablecer este icono'),
    todos: crearBotonIcono(Trash2, 'Restablecer todos los iconos'),
    arriba: crearBotonIcono(ArrowUp, 'Mover píxeles arriba'),
    abajo: crearBotonIcono(ArrowDown, 'Mover píxeles abajo'),
    izquierda: crearBotonIcono(ArrowLeft, 'Mover píxeles a la izquierda'),
    derecha: crearBotonIcono(ArrowRight, 'Mover píxeles a la derecha'),
  };
}

/** Lo que comparten el estado y el pintado del editor. */
interface EditorIconos {
  seleccionado: string;
  variante: VarianteIcono;
  celdas: string[][];
  buscador: HTMLInputElement;
  lista: HTMLElement;
  nombre: HTMLElement;
  estado: HTMLElement;
  boton16: HTMLButtonElement;
  boton24: HTMLButtonElement;
  vista: HTMLElement;
  rejilla: HTMLElement;
}

function ladoDe(e: EditorIconos): number {
  return e.variante === 'v16' ? 16 : 24;
}

function filasDe(e: EditorIconos): string[] {
  return e.celdas.map((fila) => fila.join(''));
}

function cargarBorrador(e: EditorIconos): void {
  e.celdas = matrizEfectiva(e.seleccionado, e.variante).map((fila) => fila.split(''));
}

function pintarVista(e: EditorIconos): void {
  e.vista.replaceChildren(svgMac1Bit(matrizAVariante(filasDe(e)), 56));
}

function pintarRejilla(e: EditorIconos): void {
  e.rejilla.replaceChildren();
  e.rejilla.style.setProperty('--lado', String(ladoDe(e)));
  e.celdas.forEach((fila, y) => {
    fila.forEach((caracter, x) => {
      e.rejilla.appendChild(crearCeldaRejilla(x, y, caracter, (cx, cy, conMayus) => alternar(e, cx, cy, conMayus)));
    });
  });
}

function alternar(e: EditorIconos, x: number, y: number, conMayus: boolean): void {
  const objetivo = conMayus ? 'W' : '#';
  e.celdas[y][x] = e.celdas[y][x] === objetivo ? '.' : objetivo;
  const celda = e.rejilla.querySelector<HTMLElement>(`[data-x="${x}"][data-y="${y}"]`);
  if (celda) celda.className = claseCelda(e.celdas[y][x]);
  pintarVista(e);
}

function pintarCabecera(e: EditorIconos): void {
  e.nombre.textContent = e.seleccionado;
  e.estado.textContent = estaEditado(e.seleccionado) ? 'editado' : '';
  e.boton16.classList.toggle('activo', e.variante === 'v16');
  e.boton24.classList.toggle('activo', e.variante === 'v24');
}

function pintarLista(e: EditorIconos): void {
  e.lista.replaceChildren();
  const filtro = e.buscador.value.trim().toLowerCase();
  for (const id of idsDelCatalogo()) {
    if (filtro && !id.toLowerCase().includes(filtro)) continue;
    const item = createEl('button', {
      type: 'button',
      className: id === e.seleccionado ? 'icon-editor-item activo' : 'icon-editor-item',
    });
    item.appendChild(svgMac1Bit(matrizAVariante(matrizEfectiva(id, 'v16')), 16));
    item.appendChild(createEl('span', { textContent: id }));
    if (estaEditado(id)) item.appendChild(createEl('span', { className: 'icon-editor-punto' }));
    item.addEventListener('click', () => seleccionar(e, id));
    e.lista.appendChild(item);
  }
}

function pintarTodo(e: EditorIconos): void {
  pintarCabecera(e);
  pintarRejilla(e);
  pintarVista(e);
  pintarLista(e);
}

function seleccionar(e: EditorIconos, id: string): void {
  e.seleccionado = id;
  cargarBorrador(e);
  pintarTodo(e);
}

/* Desplaza todos los píxeles (tinta y fondo) un paso; lo que sale
 * por un borde se pierde. Sirve para centrar el dibujo en la rejilla. */
function desplazar(e: EditorIconos, dx: number, dy: number): void {
  const total = ladoDe(e);
  const nuevas: string[][] = Array.from({ length: total }, () => Array<string>(total).fill('.'));
  e.celdas.forEach((fila, y) => fila.forEach((caracter, x) => {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && nx < total && ny >= 0 && ny < total) nuevas[ny][nx] = caracter;
  }));
  e.celdas = nuevas;
  pintarRejilla(e);
  pintarVista(e);
}

function conectarBotonesIconEditor(e: EditorIconos, botones: BotonesIconEditor): void {
  e.boton16.addEventListener('click', () => { e.variante = 'v16'; cargarBorrador(e); pintarTodo(e); });
  e.boton24.addEventListener('click', () => { e.variante = 'v24'; cargarBorrador(e); pintarTodo(e); });
  botones.guardar.addEventListener('click', () => {
    guardarEdicion(e.seleccionado, e.variante, filasDe(e));
    pintarCabecera(e);
    pintarLista(e);
  });
  botones.restablecer.addEventListener('click', () => {
    restablecerIcono(e.seleccionado);
    cargarBorrador(e);
    pintarTodo(e);
  });
  botones.todos.addEventListener('click', () => {
    if (window.confirm('Restablecer todos los iconos a sus valores por defecto?')) {
      restablecerTodos();
      cargarBorrador(e);
      pintarTodo(e);
    }
  });
  botones.arriba.addEventListener('click', () => desplazar(e, 0, -1));
  botones.abajo.addEventListener('click', () => desplazar(e, 0, 1));
  botones.izquierda.addEventListener('click', () => desplazar(e, -1, 0));
  botones.derecha.addEventListener('click', () => desplazar(e, 1, 0));
  e.buscador.addEventListener('input', () => pintarLista(e));
}

function crearEstructuraIconEditor(e: EditorIconos, botones: BotonesIconEditor): HTMLElement {
  const filaTamano = createEl('div', { className: 'icon-editor-fila' }, e.boton16, e.boton24, e.estado);
  const padMover = createEl('div', { className: 'icon-editor-mover' },
    createEl('span'), botones.arriba, createEl('span'),
    botones.izquierda, createEl('span'), botones.derecha,
    createEl('span'), botones.abajo, createEl('span'));
  const rail = createEl('div', { className: 'icon-editor-rail' }, botones.guardar, botones.restablecer, botones.todos, padMover);
  const lienzo = createEl('div', { className: 'icon-editor-lienzo' }, e.rejilla, rail);
  const ayuda = createEl('p', {
    className: 'icon-editor-ayuda',
    textContent: 'Clic: tinta · Mayús+clic: fondo · Las flechas mueven todos los píxeles. Con cuenta, los cambios se guardan en tu cuenta; sin cuenta, solo en este navegador.',
  });
  const columna = createEl('div', { className: 'icon-editor-columna' });
  columna.append(e.nombre, filaTamano, e.vista, lienzo, ayuda);
  const listaColumna = createEl('div', { className: 'icon-editor-lista-columna' }, e.buscador, e.lista);
  return createEl('div', { className: 'icon-editor' }, listaColumna, columna);
}

export function renderIconEditor(): { element: HTMLElement } {
  asegurarDefaultsGuardados();
  const e: EditorIconos = {
    seleccionado: 'Folder',
    variante: 'v16',
    celdas: [],
    buscador: createEl('input', { type: 'search', className: 'icon-editor-buscador', placeholder: 'Buscar icono…' }),
    lista: createEl('div', { className: 'icon-editor-lista' }),
    nombre: createEl('div', { className: 'icon-editor-nombre' }),
    estado: createEl('span', { className: 'icon-editor-estado' }),
    boton16: createEl('button', { type: 'button', className: 'icon-editor-boton', textContent: '16' }),
    boton24: createEl('button', { type: 'button', className: 'icon-editor-boton', textContent: '24' }),
    vista: createEl('div', { className: 'icon-editor-vista' }),
    rejilla: createEl('div', { className: 'icon-editor-rejilla' }),
  };
  const botones = crearBotonesIconEditor();
  conectarBotonesIconEditor(e, botones);
  const raiz = crearEstructuraIconEditor(e, botones);
  seleccionar(e, 'Folder');
  return { element: raiz };
}
