// Fondo vivo del hero (o de la cabecera de cada página) y de la banda de marca: un
// solo shader con dos modos
// (src/shaders/degradado.frag). Hay un único lienzo WebGL, que se muda a la sección
// que esté a la vista, y deja de dibujar cuando no se ve ninguna.
//
// Va con WebGL 2 directo y no con Three.js: para un rectángulo con un shader, Three.js
// sumaba 132 KB (gzip) y ~80 ms de arranque en un celular, y no aportaba nada más.
//
// Siempre se monta encima del degradado estático de CSS y aparece con un fundido.
// Si algo falla (sin WebGL 2, contexto perdido, un dispositivo que no llega a ~30
// cuadros por segundo) se retira y vuelve a verse la versión estática, sin errores.

import fuenteVertice from '../shaders/degradado.vert?raw';
import fuenteFragmento from '../shaders/degradado.frag?raw';

const TACTIL = window.matchMedia('(pointer: coarse)').matches;

// Resolución del dibujo, en proporción de los píxeles CSS. El degradado del hero es
// difuso: a media resolución se ve igual y cuesta la cuarta parte (el grano va
// aparte, nítido, en CSS). Las líneas de la banda sí necesitan nitidez.
const ESCALA = {
  hero: TACTIL ? 0.4 : 0.5,
  banda: Math.min(window.devicePixelRatio || 1, 1.5),
};
const MODO = { hero: 0, banda: 1 };

// Cada cuántos refrescos de la pantalla se dibuja. El fondo se mueve lento: en el celular
// alcanza con 30 cuadros por segundo (ahorra batería). En la compu se dibuja en cada
// refresco hasta ~100 Hz; en pantallas más rápidas, uno de cada 2 o 3 (120 Hz → 60,
// 144 → 72, 165 → 82, 240 → 80): dibujarlo 240 veces por segundo no se nota y le saca
// placa de video al scroll, que sí va a todos los Hz de la pantalla.
// Se cuentan refrescos (no milisegundos), así el ritmo queda parejo; los Hz de la pantalla
// se miden mientras anda (cambian al pasar la ventana a otro monitor, o en ahorro de batería).
// El movimiento se calcula con el tiempo real: va a la misma velocidad en cualquier pantalla.
function cadaCuantosRefrescos(intervalo) {
  return TACTIL ? Math.max(1, Math.round(1000 / 30 / intervalo)) : Math.max(1, Math.ceil(9.5 / intervalo));
}

// Prueba de rendimiento: después de unos cuadros de calentamiento, si la mediana
// entre cuadros pasa de ~34 ms (menos de 30 por segundo), el dispositivo no da.
const PRUEBA = { calentamiento: 30, muestras: 60, maximo: 34 };

export function iniciarShader() {
  // En el inicio, el hero; en las otras páginas, su cabecera (cada una con su color al
  // frente: data-variante en el HTML)
  const fondoHero = document.querySelector('.hero__fondo, .cabecera__fondo');
  const banda = document.querySelector('.banda');
  const variante = Number(fondoHero?.dataset.variante ?? 0);
  if (!fondoHero) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'shader';
  canvas.setAttribute('aria-hidden', 'true');

  // Sin WebGL 2 no se hace nada (y no queda ningún error en la consola)
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });
  if (!gl) return marcar('estatico');

  const programa = crearPrograma(gl);
  const u = {};

  const contenedores = { hero: fondoHero, banda };
  let lugar = null; // 'hero', 'banda' o null (no se ve ninguno)
  let listo = false;
  let retirado = false;

  // ---------- Dibujo ----------
  let pedido = 0;
  let anterior = 0;
  let ultimoDibujo = 0;
  let tiempo = 0;
  const mouse = { x: 0, y: 0 };
  const objetivo = { x: 0, y: 0 };
  const prueba = [];
  let cuadros = 0;
  // Ritmo de la pantalla: los últimos intervalos entre refrescos
  const intervalos = [];
  let cadaCuantos = cadaCuantosRefrescos(1000 / 60);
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

  function arrancar() {
    if (pedido || !listo || !lugar || retirado) return;
    anterior = ultimoDibujo = performance.now();
    refrescos = cadaCuantos; // el primer cuadro se dibuja enseguida
    pedido = requestAnimationFrame(cuadro);
  }

  function medirPantalla(intervalo) {
    if (intervalo <= 0 || intervalo > 100) return; // saltos (pestaña oculta, tirón): no cuentan
    intervalos.push(intervalo);
    if (intervalos.length < 24) return;
    // El promedio (los saltos largos ya se descartaron): si los cuadros llegan desparejos
    // (uno corto, uno largo), la mediana engaña y el promedio no
    cadaCuantos = cadaCuantosRefrescos(intervalos.reduce((a, b) => a + b, 0) / intervalos.length);
    intervalos.length = 0;
  }

  function detener() {
    cancelAnimationFrame(pedido);
    pedido = 0;
  }

  function medir(intervalo) {
    if (prueba.length >= PRUEBA.muestras) return;
    // Los saltos largos (pestaña en segundo plano, recién arrancado) no cuentan
    if (++cuadros <= PRUEBA.calentamiento || intervalo > 250) return;
    prueba.push(intervalo);
    if (prueba.length < PRUEBA.muestras) return;
    prueba.sort((a, b) => a - b);
    if (prueba[prueba.length >> 1] > PRUEBA.maximo) retirar();
  }

  // ---------- Dónde dibuja ----------
  function ajustar() {
    if (!lugar || !listo) return;
    const contenedor = contenedores[lugar];
    const ancho = Math.max(1, Math.round(contenedor.clientWidth * ESCALA[lugar]));
    const alto = Math.max(1, Math.round(contenedor.clientHeight * ESCALA[lugar]));
    if (canvas.width !== ancho || canvas.height !== alto) {
      canvas.width = ancho;
      canvas.height = alto;
    }
    gl.viewport(0, 0, ancho, alto);
    gl.uniform2f(u.uResolucion, ancho, alto);
    gl.uniform1f(u.uModo, MODO[lugar]);
    gl.uniform1f(u.uVariante, lugar === 'hero' ? variante : 0);
    // Un cuadro en el momento, para que nunca se vea el lienzo vacío
    dibujar();
  }

  function mudar(nuevo) {
    lugar = nuevo;
    if (!lugar) return detener();
    const contenedor = contenedores[lugar];
    if (canvas.parentNode !== contenedor) {
      // En la banda va detrás del fundido y del logotipo, encima de las ondas de SVG
      const ondas = lugar === 'banda' && contenedor.querySelector('.banda__ondas');
      if (ondas) ondas.after(canvas);
      else contenedor.append(canvas);
    }
    ajustar();
    arrancar();
  }

  const visibles = new Set();
  const observador = new IntersectionObserver(
    (entradas) => {
      for (const { target, isIntersecting } of entradas) {
        if (isIntersecting) visibles.add(target);
        else visibles.delete(target);
      }
      const nuevo = visibles.has(fondoHero) ? 'hero' : visibles.has(banda) ? 'banda' : null;
      if (nuevo !== lugar) mudar(nuevo);
    },
    { rootMargin: '10% 0px' },
  );
  const medidas = new ResizeObserver(ajustar);
  for (const contenedor of Object.values(contenedores)) {
    if (!contenedor) continue;
    observador.observe(contenedor);
    medidas.observe(contenedor);
  }

  // ---------- Mouse ----------
  const alMover = (evento) => {
    if (evento.pointerType !== 'mouse') return;
    objetivo.x = (evento.clientX / window.innerWidth) * 2 - 1;
    objetivo.y = 1 - (evento.clientY / window.innerHeight) * 2;
  };
  window.addEventListener('pointermove', alMover, { passive: true });

  // ---------- Retirada ----------
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  const alCambiarPreferencia = () => reducido.matches && retirar();
  reducido.addEventListener('change', alCambiarPreferencia);
  canvas.addEventListener('webglcontextlost', () => retirar());

  function retirar() {
    if (retirado) return;
    retirado = true;
    detener();
    observador.disconnect();
    medidas.disconnect();
    window.removeEventListener('pointermove', alMover);
    reducido.removeEventListener('change', alCambiarPreferencia);
    marcar('estatico');
    // Se apaga con un fundido y vuelve a verse el degradado estático
    canvas.classList.remove('shader--listo');
    setTimeout(() => {
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }, 1500);
  }

  // ---------- Arranque ----------
  // El shader se compila en segundo plano: el programa se usa recién cuando está listo
  esperarCompilacion(gl, programa).then(() => {
    if (retirado) return;
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
      // Solo puede pasar por un error en el shader: se avisa mientras se desarrolla
      if (import.meta.env.DEV) console.error(gl.getProgramInfoLog(programa), ...gl.getAttachedShaders(programa).map((s) => gl.getShaderInfoLog(s)));
      return retirar();
    }
    gl.useProgram(programa);
    for (const nombre of ['uTiempo', 'uResolucion', 'uMouse', 'uModo', 'uVariante']) u[nombre] = gl.getUniformLocation(programa, nombre);
    listo = true;
    marcar('activo');
    if (lugar) mudar(lugar);
    // El fundido de entrada arranca en el cuadro siguiente al primer dibujo
    requestAnimationFrame(() => canvas.classList.add('shader--listo'));
  });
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
  // Que la GPU arranque ya, mientras la página sigue con lo suyo
  gl.flush();
  return programa;
}

// La GPU compila el shader por su lado, pero la primera vez que la página usa el
// programa (o pregunta si compiló) se queda esperando a que termine. Con
// KHR_parallel_shader_compile se puede preguntar si ya terminó sin esperar, cada
// cuadro. Sin la extensión (por ejemplo, sin GPU, donde compilar lleva cientos de
// milisegundos) se le da un tiempo antes de tocarlo.
const ESPERA_SIN_EXTENSION = 1000;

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

// Estado en <html data-shader>, para las pruebas y para depurar
function marcar(estado) {
  document.documentElement.dataset.shader = estado;
}
