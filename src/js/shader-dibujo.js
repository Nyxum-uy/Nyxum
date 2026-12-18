// El dibujo del fondo vivo: WebGL 2 y el shader del degradado (src/shaders/degradado.*).
// No toca la página (nada de DOM): lo usa el worker (js/shader-worker.js), que dibuja en
// otro hilo, y la página misma si el navegador no deja dibujar desde un worker.
//
// Avisa lo que pasa con avisar(tipo):
//   'listo'     compiló y ya hay un cuadro dibujado
//   'sin-webgl' no hay WebGL 2 (o el shader no compiló)
//   'lento'     el equipo no llega a ~30 cuadros por segundo
//   'perdido'   se perdió el contexto de WebGL

import fuenteVertice from '../shaders/degradado.vert?raw';
import fuenteFragmento from '../shaders/degradado.frag?raw';

// Prueba de rendimiento: después de unos cuadros de calentamiento, si la mediana
// entre cuadros pasa de ~34 ms (menos de 30 por segundo), el dispositivo no da.
// Y si los cuadros tardan muchísimo (más de 150 ms, varios seguidos), se retira
// enseguida, sin esperar a juntar todas las muestras.
const PRUEBA = { calentamiento: 30, muestras: 60, maximo: 34, rapida: 3, muyLento: 150, seguidos: 4 };

// La GPU compila el shader por su lado, pero la primera vez que se usa el programa (o
// se pregunta si compiló) hay que esperarla. Con KHR_parallel_shader_compile se puede
// preguntar si ya terminó sin esperar, cada cuadro. Sin la extensión (por ejemplo, sin
// GPU, donde compilar lleva cientos de milisegundos) se le da un tiempo antes de tocarlo.
const ESPERA_SIN_EXTENSION = 1000;

// Cada cuántos refrescos de la pantalla se dibuja. El fondo se mueve lento: en el celular
// alcanza con 30 cuadros por segundo (ahorra batería). En la compu se dibuja en cada
// refresco hasta ~100 Hz; en pantallas más rápidas, uno de cada 2 o 3 (120 Hz → 60,
// 144 → 72, 165 → 82, 240 → 80): dibujarlo 240 veces por segundo no se nota y le saca
// placa de video al scroll, que sí va a todos los Hz de la pantalla.
// Se cuentan refrescos (no milisegundos), así el ritmo queda parejo; los Hz de la pantalla
// se miden mientras anda (cambian al pasar la ventana a otro monitor, o en ahorro de batería).
// El movimiento se calcula con el tiempo real: va a la misma velocidad en cualquier pantalla.
function cadaCuantosRefrescos(intervalo, tactil) {
  return tactil ? Math.max(1, Math.round(1000 / 30 / intervalo)) : Math.max(1, Math.ceil(9.5 / intervalo));
}

/**
 * @param canvas  un <canvas> o un OffscreenCanvas
 * @param avisar  función que recibe 'listo', 'sin-webgl', 'lento' o 'perdido'
 * @param tactil  true en celulares y tablets: dibuja a 30 cuadros por segundo
 * @returns el control del dibujo, o null si no hay WebGL 2
 */
export function crearDibujo(canvas, { avisar, tactil }) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;

  const programa = crearPrograma(gl);
  const u = {};
  let listo = false;
  let terminado = false;

  let pedido = 0;
  let anterior = 0;
  let ultimoDibujo = 0;
  let tiempo = 0;
  const mouse = { x: 0, y: 0 };
  const objetivo = { x: 0, y: 0 };
  const prueba = [];
  let probado = false;
  let seguidosLentos = 0;
  let cuadros = 0;
  let activo = false;
  // El tamaño y el modo que pidió la página mientras el shader compilaba
  let lugarPendiente = null;
  // Ritmo de la pantalla: los últimos intervalos entre refrescos
  const intervalos = [];
  let cadaCuantos = cadaCuantosRefrescos(1000 / 60, tactil);
  let refrescos = 0;

  function dibujar() {
    gl.uniform1f(u.uTiempo, tiempo);
    gl.uniform2f(u.uMouse, mouse.x, mouse.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function cuadro(ahora) {
    pedido = requestAnimationFrame(cuadro);
    medir(ahora - anterior);
    medirPantalla(ahora - anterior);
    anterior = ahora;
    if (++refrescos < cadaCuantos) return;
    refrescos = 0;
    const paso = Math.min(ahora - ultimoDibujo, 100) / 1000;
    ultimoDibujo = ahora;
    tiempo += paso;
    // El fondo sigue al mouse con retraso, sin saltos
    const seguir = 1 - Math.exp(-paso * 2.5);
    mouse.x += (objetivo.x - mouse.x) * seguir;
    mouse.y += (objetivo.y - mouse.y) * seguir;
    dibujar();
  }

  function medirPantalla(intervalo) {
    if (intervalo <= 0 || intervalo > 100) return; // saltos (pestaña oculta, tirón): no cuentan
    intervalos.push(intervalo);
    if (intervalos.length < 24) return;
    // El promedio (los saltos largos ya se descartaron): si los cuadros llegan desparejos
    // (uno corto, uno largo), la mediana engaña y el promedio no
    cadaCuantos = cadaCuantosRefrescos(intervalos.reduce((a, b) => a + b, 0) / intervalos.length, tactil);
    intervalos.length = 0;
  }

  // Con la pestaña en segundo plano no se dibuja (la página avisa con detener), así
  // que los intervalos largos son del equipo: cuentan
  function medir(intervalo) {
    if (probado) return;
    cuadros += 1;
    if (cuadros > PRUEBA.rapida) {
      seguidosLentos = intervalo > PRUEBA.muyLento ? seguidosLentos + 1 : 0;
      if (seguidosLentos >= PRUEBA.seguidos) return terminarPrueba(true);
    }
    if (cuadros <= PRUEBA.calentamiento) return;
    prueba.push(intervalo);
    if (prueba.length < PRUEBA.muestras) return;
    prueba.sort((a, b) => a - b);
    terminarPrueba(prueba[prueba.length >> 1] > PRUEBA.maximo);
  }

  function terminarPrueba(lento) {
    probado = true;
    if (lento) avisar('lento');
  }

  function seguirSiCorresponde() {
    if (pedido || !listo || !activo || terminado) return;
    anterior = ultimoDibujo = performance.now();
    refrescos = cadaCuantos; // el primer cuadro se dibuja enseguida
    pedido = requestAnimationFrame(cuadro);
  }

  canvas.addEventListener('webglcontextlost', () => {
    terminar();
    avisar('perdido');
  });

  function terminar() {
    terminado = true;
    cancelAnimationFrame(pedido);
    pedido = 0;
  }

  // El shader se compila en segundo plano: el programa se usa recién cuando está listo
  esperarCompilacion(gl, programa).then(() => {
    if (terminado) return;
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
      // Solo puede pasar por un error en el shader: se avisa mientras se desarrolla
      if (import.meta.env.DEV) console.error(gl.getProgramInfoLog(programa), ...gl.getAttachedShaders(programa).map((s) => gl.getShaderInfoLog(s)));
      terminar();
      return avisar('sin-webgl');
    }
    gl.useProgram(programa);
    for (const nombre of ['uTiempo', 'uResolucion', 'uMouse', 'uModo', 'uVariante']) u[nombre] = gl.getUniformLocation(programa, nombre);
    listo = true;
    if (lugarPendiente) control.ajustar(...lugarPendiente);
    avisar('listo');
    seguirSiCorresponde();
  });

  const control = {
    /** Tamaño del dibujo en píxeles, modo (0 hero, 1 banda) y color al frente */
    ajustar(ancho, alto, modo, variante) {
      lugarPendiente = [ancho, alto, modo, variante];
      if (!listo || terminado) return;
      if (canvas.width !== ancho || canvas.height !== alto) {
        canvas.width = ancho;
        canvas.height = alto;
      }
      gl.viewport(0, 0, ancho, alto);
      gl.uniform2f(u.uResolucion, ancho, alto);
      gl.uniform1f(u.uModo, modo);
      gl.uniform1f(u.uVariante, variante);
      // Un cuadro en el momento, para que nunca se vea el lienzo vacío
      dibujar();
    },
    /** Posición del mouse, de -1 a 1 */
    mouse(x, y) {
      objetivo.x = x;
      objetivo.y = y;
    },
    arrancar() {
      activo = true;
      seguirSiCorresponde();
    },
    detener() {
      activo = false;
      cancelAnimationFrame(pedido);
      pedido = 0;
    },
    destruir() {
      terminar();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
  return control;
}

function crearPrograma(gl) {
  const programa = gl.createProgram();
  for (const [tipo, fuente] of [
    [gl.VERTEX_SHADER, fuenteVertice],
    [gl.FRAGMENT_SHADER, fuenteFragmento],
  ]) {
    const shader = gl.createShader(tipo);
    gl.shaderSource(shader, fuente);
    gl.compileShader(shader);
    gl.attachShader(programa, shader);
  }
  gl.linkProgram(programa);
  // Que la GPU arranque ya
  gl.flush();
  return programa;
}

function esperarCompilacion(gl, programa) {
  const paralelo = gl.getExtension('KHR_parallel_shader_compile');
  return new Promise((listo) => {
    if (!paralelo) {
      setTimeout(listo, ESPERA_SIN_EXTENSION);
      return;
    }
    const mirar = () =>
      gl.getProgramParameter(programa, paralelo.COMPLETION_STATUS_KHR) ? listo() : requestAnimationFrame(mirar);
    mirar();
  });
}
