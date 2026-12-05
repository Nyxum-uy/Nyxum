// Punto de entrada del one-page.
import './js/fuentes.js';

import './styles/tokens.css';
import './styles/base.css';
import './styles/componentes.css';
import './styles/iconos.css';

import './styles/secciones/nav.css';
import './styles/secciones/hero.css';
import './styles/secciones/caos.css';
import './styles/secciones/manifiesto.css';
import './styles/secciones/como-trabajamos.css';
import './styles/secciones/que-automatizamos.css';
import './styles/secciones/para-quien.css';
import './styles/secciones/seguridad.css';
import './styles/secciones/banda.css';
import './styles/secciones/contacto.css';
import './styles/secciones/footer.css';
import 'lenis/dist/lenis.css'; // solo aplica cuando Lenis está activo (clase .lenis)

import { iniciarNav } from './js/nav.js';
import { iniciarFormulario } from './js/formulario.js';

iniciarNav();
iniciarFormulario();

// El movimiento (GSAP, ScrollTrigger, SplitText y Lenis) va en un archivo aparte:
// no frena la primera pintura y, con movimiento reducido, ni se descarga.
// La entrada del hero es CSS, así que no depende de esto.
if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  // "Del caos al nexo" pasa a su versión animada desde ya: así la página se
  // acomoda una sola vez, antes de que llegue GSAP (si no carga, vuelve a la estática)
  const caos = document.querySelector('.caos');
  caos?.classList.add('caos--animado');
  const movimiento = import('./js/movimiento.js')
    // Cargar las librerías y ponerlas en marcha van en dos tareas separadas,
    // para no trabar la página en una sola tarea larga
    .then(({ iniciarMovimiento }) => new Promise((listo) => setTimeout(() => listo(iniciarMovimiento()))))
    .catch(() => caos?.classList.remove('caos--animado'));

  cargarShader(movimiento);
}

// El fondo vivo del hero y la banda (WebGL) llega último: cuando la página ya cargó,
// el movimiento está armado (ScrollTrigger mide todo en el cuadro siguiente) y no hay
// nada más que hacer. Crear el contexto WebGL y compilar el shader compite por el
// procesador; sin GPU (como en Lighthouse) eso lleva cientos de milisegundos.
// Mientras tanto (o si no llega) se ve el degradado estático de CSS.
// Ni se descarga si el dispositivo pide ahorrar datos o tiene muy poca memoria.
function cargarShader(movimiento) {
  const ahorro = navigator.connection?.saveData;
  const pocaMemoria = (navigator.deviceMemory ?? 8) < 4 || (navigator.hardwareConcurrency ?? 8) < 4;
  if (ahorro || pocaMemoria) return;

  const cargada = new Promise((listo) => {
    if (document.readyState === 'complete') listo();
    else window.addEventListener('load', listo, { once: true });
  });
  const cuadro = () => new Promise((listo) => requestAnimationFrame(() => setTimeout(listo)));
  const reposo = () =>
    new Promise((listo) =>
      'requestIdleCallback' in window ? requestIdleCallback(listo, { timeout: 3000 }) : setTimeout(listo, 500),
    );

  Promise.all([cargada, movimiento])
    .then(cuadro)
    .then(reposo)
    .then(() => import('./js/hero-shader.js'))
    .then(({ iniciarShader }) => iniciarShader())
    .catch(() => {});
}
