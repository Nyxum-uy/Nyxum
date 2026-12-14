// El fondo vivo dibujado en otro hilo (un worker). Crear el contexto de WebGL bloquea
// unos 100 a 250 ms en Windows, y dibujar cada cuadro también lleva su tiempo: acá eso
// no frena el scroll, el cursor ni las animaciones de la página.
// La página (js/hero-shader.js) manda qué hacer; esto dibuja y avisa cómo le va.

import { crearDibujo } from './shader-dibujo.js';

let dibujo = null;
const avisar = (tipo) => self.postMessage({ tipo });

self.onmessage = ({ data }) => {
  if (data.tipo === 'iniciar') {
    // Sin requestAnimationFrame en el worker (navegadores viejos) dibuja la página
    if (typeof self.requestAnimationFrame !== 'function') return avisar('sin-worker');
    dibujo = crearDibujo(data.canvas, { avisar, entreCuadros: data.entreCuadros });
    // Sin WebGL desde un worker (pero quizá sí en la página): que pruebe la página
    if (!dibujo) avisar('sin-worker');
    return;
  }
  if (!dibujo) return;
  if (data.tipo === 'ajustar') dibujo.ajustar(...data.args);
  else if (data.tipo === 'mouse') dibujo.mouse(...data.args);
  else if (data.tipo === 'arrancar') dibujo.arrancar();
  else if (data.tipo === 'detener') dibujo.detener();
  else if (data.tipo === 'destruir') {
    dibujo.destruir();
    dibujo = null;
    self.close();
  }
};
