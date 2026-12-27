/* wandori.os — Envoltorio VST para paginas standalone fuera de ventana.
 * Las apps de AppRegistry declaran estilo: 'vst' y el shell aplica el scope;
 * solo las rutas sueltas (verificar correo, restablecer, autorizar plugin)
 * usan este helper para marcar su raiz. */

export function marcarEstiloVst<T extends HTMLElement>(element: T): T {
  element.setAttribute('data-estilo', 'vst');
  return element;
}
