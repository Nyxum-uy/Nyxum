// 5.3 Del caos al nexo: la sección queda fijada mientras scrolleás y, al ritmo
// del scroll, los 8 círculos de tareas manuales se juntan y forman el asterisco.
//
// La fija el navegador (position: sticky, en caos.css) y no ScrollTrigger: con pin, la
// sección se acomodaba de golpe un instante antes o después de llegar, y se notaba un
// saltito. Acá solo se anima lo de adentro.
//
//   1. Cada círculo viaja a la punta de "su" brazo (data-brazo en el HTML), se achica
//      y se rellena hasta ser un punto; los íconos se apagan.
//   2. Los brazos crecen desde el centro, en blanco, y alcanzan los puntos.
//   3. "Hoy: …" deja lugar a "Con Nyxum: …".
//   4. El asterisco se tiñe con el degradado y se enciende el resplandor.
//   5. Ya completo, gira despacio hasta que la sección se suelta.
//
// Sin JavaScript o con movimiento reducido queda la versión estática (antes / después).

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// Medidas del asterisco como proporción del lado del cuadrado: el SVG ocupa el 58 %
// (caos.css); cada brazo mide 47 de largo y 15 de ancho, sobre 100 unidades.
const SVG = 0.58;
const ANCHO_BRAZO = SVG * 0.15;
// Cada círculo termina como un punto del ancho del brazo, metido en su punta
const RADIO_PUNTA = SVG * 0.47 - ANCHO_BRAZO / 2;
const ESCALA_PUNTO = ANCHO_BRAZO / 0.23; // el círculo mide el 23 % del cuadrado

// Para interacciones.js: cuánto avanzó la animación (de 0 a 1) y aviso cada vez que cambia
let disparador = null;
const avisos = new Set();
export const progresoCaos = () => disparador?.progress ?? 0;
/** Llama a aviso(progreso) en cada avance. Devuelve la función para dejar de avisar. */
export function alAvanzarCaos(aviso) {
  avisos.add(aviso);
  return () => avisos.delete(aviso);
}

export function iniciarCaos() {
  const seccion = document.querySelector('.caos');
  if (!seccion) return;

  // main.js ya puso la versión animada para que se pinte así desde el principio
  seccion.classList.add('caos--animado');

  const escena = seccion.querySelector('.caos__escena');
  const circulos = gsap.utils.toArray('.caos__circulo', escena);
  const [fraseAntes, fraseDespues] = seccion.querySelectorAll('.caos__frase');

  // Cuánto tiene que moverse el centro de un círculo para llegar a la punta de su brazo
  const hastaLaPunta = (circulo, eje) => {
    const lado = escena.offsetWidth;
    const angulo = (Number(circulo.dataset.brazo) * Math.PI) / 4;
    const punta = lado / 2 + RADIO_PUNTA * lado * (eje === 'x' ? Math.cos(angulo) : Math.sin(angulo));
    const centro = (eje === 'x' ? circulo.offsetLeft : circulo.offsetTop) + circulo.offsetWidth / 2;
    return punta - centro;
  };

  // El estado inicial está en caos.css: acá solo hay .to(), que leen sus valores
  // recién cuando el scroll llega a ese tramo. Los brazos crecen con --crece, que
  // maneja un scaleX en CSS (con el transform de SVG, GSAP tenía que medir cada
  // brazo al cargar la página).
  const tl = gsap
    .timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: seccion,
        // Los círculos empiezan a moverse un poco antes de que la sección termine de llegar:
        // cuando se queda quieta, ya hay algo en movimiento. Terminan justo antes de soltarse
        // (el largo del recorrido está en caos.css)
        start: 'top 22%',
        end: 'bottom bottom',
        scrub: 0.8,
        invalidateOnRefresh: true,
        onUpdate: (self) => avisos.forEach((aviso) => aviso(self.progress)),
      },
    })
    .to(
      circulos,
      {
        x: (_, circulo) => hastaLaPunta(circulo, 'x'),
        y: (_, circulo) => hastaLaPunta(circulo, 'y'),
        scale: ESCALA_PUNTO,
        duration: 4,
        ease: 'power2.inOut',
        stagger: { each: 0.12, from: 'random' },
      },
      0,
    )
    .to(escena.querySelectorAll('.icono, .caos__etiqueta'), { opacity: 0, duration: 1.6 }, 0.6)
    .to(circulos, { '--relleno': 1, duration: 1.4 }, 2.6)
    .to(seccion.querySelectorAll('.brazo'), { '--crece': 1, duration: 2.2, ease: 'power3.out', stagger: 0.06 }, 3.6)
    .to(fraseAntes, { opacity: 0, y: -24, filter: 'blur(8px)', duration: 1.2 }, 3.8)
    .to(circulos, { opacity: 0, duration: 1 }, 5)
    .to(fraseDespues, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.4 }, 4.8)
    .to(seccion.querySelector('.caos__brillo'), { opacity: 1, scale: 1, duration: 2 }, 5.8)
    .to(seccion.querySelector('.caos__tinte'), { opacity: 1, duration: 1.8 }, 6)
    // Tramo final: el asterisco ya completo sigue girando despacio hasta soltar la
    // sección, como un proceso que funciona solo (con 8 brazos, 45° lo dejan derecho)
    .to(seccion.querySelector('.caos__asterisco'), { rotation: 45, duration: 3.3, ease: 'power1.inOut' }, 6);

  disparador = tl.scrollTrigger;
  const deshacerAcople = window.matchMedia('(hover: hover) and (pointer: fine)').matches ? acoplar(seccion) : null;

  return () => {
    disparador = null;
    deshacerAcople?.();
    seccion.classList.remove('caos--animado');
  };
}

// Desde qué distancia (en proporción del alto de la ventana) empieza a frenar
const FRENADA = 0.3;

/**
 * El acople: sin esto, el contenido sube a la velocidad del scroll y frena en seco al fijarse.
 * Se lo corre hacia abajo lo justo para que la velocidad baje pareja hasta cero: con la sección
 * a una distancia d del borde de arriba (negativa cuando ya está fija) y r de frenada, el
 * contenido se ve en (d + r)² / 4r en vez de en d.
 * Solo en la compu, donde Lenis mueve la página en este mismo cuadro (en Android, caos.css).
 */
function acoplar(seccion) {
  const fijo = seccion.querySelector('.caos__grid');
  const poner = gsap.quickSetter(fijo, 'y', 'px');
  const alMoverse = ({ progress }) => {
    const r = window.innerHeight * FRENADA;
    poner(r * (1 - progress) ** 2 - Math.max(0, r * (1 - 2 * progress)));
  };
  ScrollTrigger.create({
    trigger: seccion,
    start: () => `top ${window.innerHeight * FRENADA}px`,
    end: () => `top ${-window.innerHeight * FRENADA}px`,
    invalidateOnRefresh: true,
    onUpdate: alMoverse,
    onRefresh: alMoverse,
  });
  return () => gsap.set(fijo, { clearProps: 'transform' });
}
