// Lo que comparten todas las páginas: tipografías, estilos base, navegación, footer y
// el arranque del movimiento. Cada página (src/paginas/) importa este archivo primero
// y después suma los estilos de sus propias secciones.
import './js/fuentes.js';

import './styles/tokens.css';
import './styles/base.css';
import './styles/componentes.css';
import './styles/iconos.css';
import './styles/transiciones.css';
import './styles/cursor.css';
import './styles/secciones/nav.css';
import './styles/secciones/footer.css';
import 'lenis/dist/lenis.css'; // solo aplica cuando Lenis está activo (clase .lenis)

import { iniciarNav } from './js/nav.js';

const REDUCIDO = '(prefers-reduced-motion: reduce)';

/**
 * Arranca la página. La navegación va siempre; el movimiento (GSAP, ScrollTrigger,
 * SplitText y Lenis) y el fondo vivo, solo si la persona no pidió reducir el movimiento.
 *   movimiento  false en páginas de puro texto (la política de privacidad)
 */
export function iniciarPagina({ movimiento = true } = {}) {
  marcarLlegada();
  iniciarNav();
  if (!movimiento || window.matchMedia(REDUCIDO).matches) return;

  // El movimiento va en un archivo aparte: no frena la primera pintura y, con
  // movimiento reducido, ni se descarga. Las entradas de cada cabecera son CSS,
  // así que no dependen de esto.
  // "Del caos al nexo" (inicio) pasa a su versión animada desde ya: así la página se
  // acomoda una sola vez, antes de que llegue GSAP (si no carga, vuelve a la estática)
  const caos = document.querySelector('.caos');
  caos?.classList.add('caos--animado');
  const cargado = import('./js/movimiento.js')
    // Cargar las librerías y ponerlas en marcha van en dos tareas separadas,
    // para no trabar la página en una sola tarea larga
    .then(({ iniciarMovimiento }) => new Promise((listo) => setTimeout(() => listo(iniciarMovimiento()))))
    .catch(() => caos?.classList.remove('caos--animado'));

  if (document.querySelector('.hero__fondo, .cabecera__fondo')) cargarShader(cargado);
}

/**
 * Si llegaste desde otra página del sitio, la navegación ya estaba en pantalla: no
 * vuelve a hacer su entrada (con la transición entre páginas, queda quieta en su lugar).
 */
function marcarLlegada() {
  try {
    if (document.referrer && new URL(document.referrer).origin === window.location.origin) {
      document.documentElement.classList.add('llegada-interna');
    }
  } catch {
    // referrer con una forma rara: se hace la entrada como siempre
  }
}

// El fondo vivo de la cabecera (WebGL) llega último. Crear el contexto WebGL y compilar
// el shader compite por el procesador (sin GPU lleva cientos de milisegundos), así que
// arranca recién cuando la persona empieza a usar la página: mueve el mouse, toca,
// scrollea o usa el teclado. Mientras tanto se ve el degradado estático de CSS, que es
// el mismo dibujo quieto, y el shader aparece encima con un fundido.
// El archivo sí se descarga antes (cuando la página terminó de cargar y el movimiento
// está armado), para que al primer gesto ya esté.
// Ni se descarga si el dispositivo pide ahorrar datos o tiene muy poca memoria.
const GESTOS = ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'scroll', 'keydown'];

function cargarShader(movimiento) {
  const ahorro = navigator.connection?.saveData;
  const pocaMemoria = (navigator.deviceMemory ?? 8) < 4 || (navigator.hardwareConcurrency ?? 8) < 4;
  if (ahorro || pocaMemoria) return;

  const cargada = new Promise((listo) => {
    if (document.readyState === 'complete') listo();
    else window.addEventListener('load', listo, { once: true });
  });
  const primerGesto = new Promise((listo) => {
    const opciones = { passive: true, capture: true };
    const alUsar = () => {
      GESTOS.forEach((gesto) => window.removeEventListener(gesto, alUsar, opciones));
      listo();
    };
    GESTOS.forEach((gesto) => window.addEventListener(gesto, alUsar, opciones));
  });
  const reposo = () =>
    new Promise((listo) =>
      'requestIdleCallback' in window ? requestIdleCallback(listo, { timeout: 1000 }) : setTimeout(listo, 200),
    );

  const modulo = Promise.all([cargada, movimiento]).then(() => import('./js/hero-shader.js'));
  Promise.all([modulo, primerGesto])
    .then(([shader]) => reposo().then(() => shader.iniciarShader()))
    .catch(() => {});
}
