// Textos que aparecen al scrollear. Se marcan en el HTML:
//   data-revelar="palabras"   título que aparece palabra por palabra, de borroso a nítido
//   data-revelar="bloque"     párrafo o tarjeta que aparece subiendo apenas
//   data-revelar="manifiesto" la frase del manifiesto, que se revela al ritmo del scroll
//   data-parallax="110"       (Así trabajamos) cuántos px sube mientras se va la cabecera
//
// Cada sección se arma cuando se está por ver (al-acercarse.js).

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { yaPaso, yaSeVe } from './al-acercarse.js';

// clamp(): aunque algo quede muy abajo en la página, igual llega a aparecer
const AL_ENTRAR = 'clamp(top 85%)';
const SECCIONES = 'main > section, .banda, .pie';

export function iniciarReveals(alAcercarse) {
  document.querySelectorAll(SECCIONES).forEach((seccion) => alAcercarse(seccion, revelarSeccion));
}

function revelarSeccion(seccion) {
  // Lo que ya quedó arriba (por ejemplo, al volver subiendo) o ya se está viendo
  // (al cargar la página) se deja como está
  const pendientes = (selector) => [...seccion.querySelectorAll(selector)].filter((el) => !yaPaso(el) && !yaSeVe(el));

  pendientes('[data-revelar="palabras"]').forEach(tituloPorPalabras);

  const bloques = pendientes('[data-revelar="bloque"]');
  if (bloques.length) revelarBloques(bloques);

  // Va atado al scroll: siempre muestra el estado que corresponde a la posición
  seccion.querySelectorAll('[data-revelar="manifiesto"]').forEach(manifiesto);

  pendientes('.banda__wordmark').forEach(logoBanda);
  pendientes('.pie__wordmark').forEach(logoPie);
}

function tituloPorPalabras(titulo) {
  // aria "auto": el título queda con su texto completo para lectores de pantalla
  SplitText.create(titulo, {
    type: 'words',
    tag: 'span',
    wordsClass: 'palabra',
    onSplit: (partes) =>
      gsap.from(partes.words, {
        opacity: 0,
        filter: 'blur(12px)',
        yPercent: 35,
        duration: 1.1,
        stagger: 0.07,
        clearProps: 'opacity,filter,transform',
        scrollTrigger: { trigger: titulo, start: AL_ENTRAR, once: true },
      }),
  });
}

function revelarBloques(elementos) {
  gsap.set(elementos, { opacity: 0, y: 28 });
  // batch: los que entran juntos (por ejemplo, los compromisos) salen escalonados
  ScrollTrigger.batch(elementos, {
    start: 'clamp(top 90%)',
    once: true,
    onEnter: (lote) =>
      gsap.to(lote, {
        opacity: 1,
        y: 0,
        duration: 0.9,
        stagger: 0.12,
        overwrite: true,
        clearProps: 'opacity,transform',
      }),
  });
}

/**
 * "Lo que hoy hacés a mano, [*] mañana se hace solo."
 * Cada palabra pasa de invisible y borrosa a nítida mientras scrolleás;
 * la píldora del asterisco aparece girando en su lugar de la frase.
 */
function manifiesto(frase) {
  SplitText.create(frase, {
    type: 'words',
    tag: 'span',
    wordsClass: 'palabra',
    onSplit: () => {
      // Palabras y píldora, en el orden en que aparecen en la frase
      const piezas = frase.querySelectorAll('.palabra, .pildora-icono');
      const tl = gsap.timeline({
        defaults: { ease: 'power2.out', duration: 1 },
        scrollTrigger: { trigger: frase, start: 'top 80%', end: 'bottom 45%', scrub: 0.6 },
      });
      piezas.forEach((pieza, i) => {
        const esPildora = pieza.classList.contains('pildora-icono');
        tl.fromTo(
          pieza,
          esPildora ? { opacity: 0, scale: 0.4, rotation: -90 } : { opacity: 0, filter: 'blur(10px)' },
          esPildora ? { opacity: 1, scale: 1, rotation: 0 } : { opacity: 1, filter: 'blur(0px)' },
          i * 0.35,
        );
      });
      return tl;
    },
  });
}

const LETRAS = { type: 'chars', tag: 'span', charsClass: 'letra', aria: 'none' };

/** "Nyxum*" de la banda: las letras suben una por una, de borrosas a nítidas. */
function logoBanda(logo) {
  SplitText.create(logo, {
    ...LETRAS,
    onSplit: (partes) =>
      gsap
        .timeline({ scrollTrigger: { trigger: logo, start: 'clamp(top 90%)', once: true } })
        .from(partes.chars, {
          opacity: 0,
          yPercent: 45,
          filter: 'blur(14px)',
          duration: 1.2,
          ease: 'expo.out',
          stagger: 0.06,
          clearProps: 'opacity,filter,transform',
        })
        .from(
          logo.querySelector('.asterisco-icono'),
          // Solo se limpia lo propio: el giro con el scroll y el mouse (interacciones.js)
          // va en la propiedad rotate y tiene que quedar
          { opacity: 0, rotation: -45, scale: 0.5, duration: 1.2, ease: 'expo.out', clearProps: 'opacity,transform' },
          0.3,
        ),
  });
}

/** "NYXUM*" del footer, recortado por el borde: las letras asoman desde abajo. */
function logoPie(logo) {
  SplitText.create(logo, {
    ...LETRAS,
    onSplit: (partes) =>
      gsap
        .timeline({ scrollTrigger: { trigger: logo, start: 'clamp(top bottom)', once: true } })
        .from(partes.chars, { yPercent: 100, duration: 1.2, ease: 'expo.out', stagger: 0.07, clearProps: 'transform' })
        .from(
          logo.querySelector('.asterisco-icono'),
          { yPercent: 100, rotation: -45, duration: 1.2, ease: 'expo.out', clearProps: 'transform' },
          0.3,
        ),
  });
}

/**
 * Desktop: las 4 tarjetas y el título de la cabecera de Cómo trabajamos flotan a
 * distintas velocidades al bajar. Arrancan en su lugar (la página carga arriba de todo)
 * y se van separando mientras la cabecera se va.
 */
export function parallaxPasos(seccion) {
  seccion.querySelectorAll('[data-parallax]').forEach((elemento) => {
    gsap.to(elemento, {
      y: -Number(elemento.dataset.parallax),
      ease: 'none',
      scrollTrigger: { trigger: seccion, start: 'top top', end: 'bottom top', scrub: true },
    });
  });
}

/** Mobile: las tarjetas apiladas que todavía no se ven aparecen de a una. */
export function pasosMobile(seccion) {
  seccion.querySelectorAll('.paso').forEach((paso) => {
    if (yaPaso(paso) || yaSeVe(paso)) return;
    gsap.from(paso, {
      opacity: 0,
      y: 32,
      duration: 0.9,
      clearProps: 'opacity,transform',
      scrollTrigger: { trigger: paso, start: AL_ENTRAR, once: true },
    });
  });
}
