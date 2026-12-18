// Quiénes somos (nosotros/): el momento de la página es la entrada de diccionario de
// "nexo". Al llegar, las sílabas "ne" y "xo" se acercan desde los costados (de borrosas
// a nítidas) y el asterisco aparece girando justo en la unión: eso es un nexo. Después
// se leen la gramática, las acepciones, el origen y, al final, la acepción de Nyxum.
// Las dos personas entran cada una desde su costado.
//
// Solo con movimiento (lo arma movimiento.js dentro de gsap.matchMedia): con
// movimiento reducido todo se ve quieto y completo, como está en el HTML.

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { yaPaso, yaSeVe } from './al-acercarse.js';

export function iniciarNosotros(alAcercarse) {
  const entrada = document.querySelector('[data-nexo]');
  if (entrada) alAcercarse(entrada.closest('section'), () => armarNexo(entrada));

  const personas = [...document.querySelectorAll('[data-equipo-persona]')];
  if (personas.length) alAcercarse(personas[0].closest('section'), () => armarEquipo(personas));
}

function armarNexo(entrada) {
  // Si ya se está viendo (pantalla muy alta) o ya quedó arriba, se deja como está
  if (yaPaso(entrada) || yaSeVe(entrada)) return;

  const [ne, xo] = entrada.querySelectorAll('.nexo__silaba');
  const union = entrada.querySelector('.nexo__union .asterisco-icono');
  const partes = entrada.querySelectorAll('[data-nexo-parte]');

  const linea = gsap.timeline({
    defaults: { ease: 'expo.out' },
    scrollTrigger: { trigger: entrada, start: 'clamp(top 75%)', once: true },
  });
  linea
    .from(ne, { xPercent: -45, opacity: 0, filter: 'blur(14px)', duration: 1.3 }, 0)
    .from(xo, { xPercent: 45, opacity: 0, filter: 'blur(14px)', duration: 1.3 }, 0)
    // El asterisco llega cuando las sílabas ya están cerca: gira 135° y queda derecho
    // (con 8 brazos, cada 45° queda igual)
    .from(union, { scale: 0, rotation: -135, opacity: 0, duration: 1.2 }, 0.35)
    .from(partes, { opacity: 0, y: 18, duration: 0.9, ease: 'power3.out', stagger: 0.14 }, 0.7);

  // Al terminar no queda ningún estilo puesto: todo vuelve a ser lo que dice el CSS
  linea.eventCallback('onComplete', () => gsap.set([ne, xo, union, ...partes], { clearProps: 'all' }));
  return () => linea.scrollTrigger?.kill();
}

function armarEquipo(personas) {
  const pendientes = personas.filter((p) => !yaPaso(p) && !yaSeVe(p));
  if (!pendientes.length) return;

  // Cada una desde su costado (en celular, apiladas, apenas desde la izquierda)
  const desde = (persona) => {
    const enFila = personas.length > 1 && personas[1].offsetTop === personas[0].offsetTop;
    if (!enFila) return -24;
    return persona === personas[0] ? -56 : 56;
  };
  gsap.set(pendientes, { opacity: 0, x: desde });
  ScrollTrigger.batch(pendientes, {
    start: 'clamp(top 88%)',
    once: true,
    onEnter: (lote) =>
      gsap.to(lote, { opacity: 1, x: 0, duration: 1.1, ease: 'expo.out', stagger: 0.12, clearProps: 'opacity,transform' }),
  });
}
