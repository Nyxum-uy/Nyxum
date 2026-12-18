// Scroll suave con Lenis, sincronizado con ScrollTrigger en un único
// requestAnimationFrame (el ticker de GSAP).

import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const DURACION_ANCLA = 1.4; // segundos del viaje al tocar un link interno

export function iniciarScroll() {
  const lenis = new Lenis({ autoRaf: false });

  // Lenis avisa cada movimiento y ScrollTrigger se actualiza en el mismo cuadro
  lenis.on('scroll', ScrollTrigger.update);
  const cuadro = (tiempo) => lenis.raf(tiempo * 1000);
  gsap.ticker.add(cuadro);
  gsap.ticker.lagSmoothing(0);

  const quitarAnclas = manejarAnclas(lenis);
  const quitarDiferidas = recalcularAlDibujar();
  const quitarDesplegables = recalcularAlDesplegar();

  // Pedidos de otras partes del sitio para bajar suave hasta un punto
  // (por ejemplo, js/explicadores.js al abrir un renglón al pie de la pantalla)
  const alPedir = (evento) => {
    evento.preventDefault();
    lenis.scrollTo(evento.detail.y, { duration: 1.1 });
  };
  document.addEventListener('nyxum:desplazar', alPedir);

  return {
    lenis,
    destruir() {
      quitarAnclas();
      quitarDiferidas();
      quitarDesplegables();
      document.removeEventListener('nyxum:desplazar', alPedir);
      gsap.ticker.remove(cuadro);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    },
  };
}

/**
 * Links dentro de la misma página (#seccion): viajan suave con Lenis, actualizan la
 * dirección y dejan el foco en la sección de destino (para quien navega con teclado).
 * Un link a la página en la que ya estás (el logo en el inicio, "Contacto" estando en
 * Contacto) no la vuelve a cargar: sube suave hasta arriba.
 */
function manejarAnclas(lenis) {
  const alHacerClick = (evento) => {
    const enlace = evento.target.closest('a[href]');
    if (!enlace || evento.defaultPrevented || evento.button !== 0) return;
    if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
    if (enlace.target || enlace.origin !== window.location.origin || enlace.pathname !== window.location.pathname) return;

    if (!enlace.hash) {
      evento.preventDefault();
      lenis.scrollTo(0, { duration: DURACION_ANCLA, onComplete: () => enfocar(document.getElementById('contenido')) });
      return;
    }

    const id = decodeURIComponent(enlace.hash.slice(1));
    const destino = id && document.getElementById(id);
    if (!destino) return;

    evento.preventDefault();
    dibujarTodo();
    lenis.scrollTo(destino, {
      duration: DURACION_ANCLA,
      onComplete: () => enfocar(destino),
    });
    if (window.location.hash !== `#${id}`) window.history.pushState(null, '', `#${id}`);
  };

  document.addEventListener('click', alHacerClick);
  return () => document.removeEventListener('click', alHacerClick);
}

function enfocar(destino) {
  if (!destino.matches('a, button, input, select, textarea, [tabindex]')) {
    destino.setAttribute('tabindex', '-1');
  }
  destino.focus({ preventScroll: true });
}

/**
 * Las secciones de abajo se dibujan recién cuando te acercás (content-visibility).
 * Para un viaje largo hay que dibujarlas antes: si no, el destino se corre mientras
 * Lenis viaja, porque cada sección cambia de alto al dibujarse.
 */
function dibujarTodo() {
  const raiz = document.documentElement;
  if (raiz.classList.contains('sin-diferir')) return;
  raiz.classList.add('sin-diferir');
  ScrollTrigger.refresh();
}

/**
 * Cuando una sección diferida se dibuja por primera vez, puede cambiar de alto y correr
 * lo que está debajo: ScrollTrigger recalcula las posiciones (una vez, agrupando los cambios).
 * Recalcular cuesta (en un celular modesto, cientos de ms), así que:
 * - se espera a que la persona deje de scrollear, y si el alto de la página no cambió, no se hace;
 * - se recalculan solo las animaciones que pueden haberse movido: las de esa sección, las de
 *   más abajo y las que abarcan toda la página (el giro del logo). Lo de arriba quedó en su
 *   lugar. Recalcular todo (ScrollTrigger.refresh) deshace y rehace también la sección fijada.
 */
function recalcularAlDibujar() {
  const dibujadas = new WeakSet();
  const recienDibujadas = new Set();
  const raiz = document.documentElement;
  let altoMedido = raiz.scrollHeight;
  let espera;

  const elemento = (valor) => (typeof valor === 'string' ? document.querySelector(valor) : valor);
  const quedaArriba = (seccion, el) => {
    const posicion = seccion.compareDocumentPosition(el);
    return Boolean(posicion & Node.DOCUMENT_POSITION_PRECEDING) && !(posicion & Node.DOCUMENT_POSITION_CONTAINS);
  };
  const sePuedeHaberMovido = (st, secciones) => {
    const marcas = [st.trigger, elemento(st.vars.endTrigger)].filter(Boolean);
    // Sin elemento: va de punta a punta de la página
    if (!marcas.length) return true;
    return secciones.some((seccion) => marcas.some((el) => !quedaArriba(seccion, el)));
  };

  const recalcular = () => {
    if (!recienDibujadas.size) return;
    if (ScrollTrigger.isScrolling()) return; // lo retoma el fin del scroll
    const secciones = [...recienDibujadas];
    recienDibujadas.clear();
    const alto = raiz.scrollHeight;
    if (alto === altoMedido) return;
    altoMedido = alto;
    ScrollTrigger.getAll()
      .filter((st) => sePuedeHaberMovido(st, secciones))
      .forEach((st) => st.refresh());
  };
  const alTerminarScroll = () => {
    clearTimeout(espera);
    espera = setTimeout(recalcular, 150);
  };
  const alRecalcular = () => { altoMedido = raiz.scrollHeight; };

  const alCambiar = (evento) => {
    if (evento.skipped || dibujadas.has(evento.target)) return;
    dibujadas.add(evento.target);
    // Con "sin-diferir" se dibujaron todas juntas a propósito, y quien lo pidió recalcula
    // (dibujarTodo, o el desplegable del índice): otro recálculo al terminar el scroll
    // caería justo cuando la persona va a tocar algo, y en Safari mueve la página.
    if (raiz.classList.contains('sin-diferir')) return;
    recienDibujadas.add(evento.target);
    clearTimeout(espera);
    espera = setTimeout(recalcular, 200);
  };

  const secciones = document.querySelectorAll('.diferida');
  secciones.forEach((s) => s.addEventListener('contentvisibilityautostatechange', alCambiar));
  ScrollTrigger.addEventListener('scrollEnd', alTerminarScroll);
  ScrollTrigger.addEventListener('refresh', alRecalcular);
  return () => {
    clearTimeout(espera);
    secciones.forEach((s) => s.removeEventListener('contentvisibilityautostatechange', alCambiar));
    ScrollTrigger.removeEventListener('scrollEnd', alTerminarScroll);
    ScrollTrigger.removeEventListener('refresh', alRecalcular);
  };
}

/**
 * Al abrir o cerrar un desplegable (los renglones del índice, las preguntas frecuentes)
 * cambia el alto de la página: ScrollTrigger recalcula cuando terminó el movimiento.
 */
function recalcularAlDesplegar() {
  let espera;
  const alCambiar = (evento) => {
    if (!(evento.target instanceof HTMLDetailsElement)) return;
    clearTimeout(espera);
    espera = setTimeout(() => ScrollTrigger.refresh(), 900);
  };
  // "toggle" no sube por el documento: se escucha en la fase de captura
  document.addEventListener('toggle', alCambiar, true);
  return () => {
    clearTimeout(espera);
    document.removeEventListener('toggle', alCambiar, true);
  };
}
