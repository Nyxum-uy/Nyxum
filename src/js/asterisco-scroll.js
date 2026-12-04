// 5.3 Del caos al nexo: la sección queda fijada mientras scrolleás y, al ritmo
// del scroll, los 8 círculos de tareas manuales se juntan y forman el asterisco.
//
//   1. Cada círculo viaja a la punta de "su" brazo (data-brazo en el HTML), se achica
//      y se rellena hasta ser un punto; los íconos se apagan.
//   2. Los brazos crecen desde el centro, en blanco, y alcanzan los puntos.
//   3. "Hoy: …" deja lugar a "Con Nexus: …".
//   4. El asterisco se tiñe con el degradado y se enciende el resplandor.
//
// Sin JavaScript o con movimiento reducido queda la versión estática (antes / después).

import { gsap } from 'gsap';

// Medidas del asterisco como proporción del lado del cuadrado: el SVG ocupa el 58 %
// (caos.css); cada brazo mide 47 de largo y 15 de ancho, sobre 100 unidades.
const SVG = 0.58;
const ANCHO_BRAZO = SVG * 0.15;
// Cada círculo termina como un punto del ancho del brazo, metido en su punta
const RADIO_PUNTA = SVG * 0.47 - ANCHO_BRAZO / 2;
const ESCALA_PUNTO = ANCHO_BRAZO / 0.23; // el círculo mide el 23 % del cuadrado
const DESKTOP = '(min-width: 900px)';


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
  // recién cuando el scroll llega a ese tramo (cargar la página no cuesta nada).
  // Los brazos son la excepción: arrancan en cero desde el centro del SVG.
  gsap
    .timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: seccion,
        pin: true,
        start: 'top top',
        // Unas 2 pantallas de scroll en desktop; más corto en mobile
        end: () => `+=${window.innerHeight * (window.matchMedia(DESKTOP).matches ? 2 : 1.3)}`,
        scrub: 0.8,
        anticipatePin: 1,
        invalidateOnRefresh: true,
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
    .fromTo(
      seccion.querySelectorAll('.brazo'),
      { scaleX: 0, svgOrigin: '50 50' },
      { scaleX: 1, svgOrigin: '50 50', duration: 2.2, ease: 'power3.out', stagger: 0.06 },
      3.6,
    )
    .to(fraseAntes, { opacity: 0, y: -24, filter: 'blur(8px)', duration: 1.2 }, 3.8)
    .to(circulos, { opacity: 0, duration: 1 }, 5)
    .to(fraseDespues, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.4 }, 4.8)
    .to(seccion.querySelector('.caos__brillo'), { opacity: 1, scale: 1, duration: 2 }, 5.8)
    .to(seccion.querySelector('.caos__tinte'), { opacity: 1, duration: 1.8 }, 6)
    // Pausa final: el asterisco completo antes de soltar la sección
    .to({}, { duration: 1.5 });

  return () => seccion.classList.remove('caos--animado');
}
