// Todo el movimiento del sitio. Se carga aparte desde comun.js, en todas las páginas:
// cada parte busca lo suyo y, si en esta página no está, no hace nada.
//
// gsap.matchMedia() arma cada parte solo cuando corresponde y la deshace sola
// si cambia la condición: si la persona activa "reducir movimiento" con la
// página abierta, Lenis se apaga y todo vuelve a su lugar, quieto y visible.

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

import { crearObservador } from './al-acercarse.js';
import { iniciarScroll } from './scroll.js';
import { iniciarCaos } from './asterisco-scroll.js';
import { iniciarReveals, parallaxPasos, pasosMobile } from './reveals.js';
import { iniciarMiniUIs } from './ui-mocks.js';
import { iniciarDemo } from './demo.js';
import { iniciarProceso } from './proceso.js';
import { iniciarSeguridad } from './seguridad.js';
import { iniciarNosotros } from './nosotros.js';
import { iniciarInteracciones } from './interacciones.js';
import { iniciarCursor } from './cursor.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

// Las reglas del brief: power3.out / expo.out y duraciones de 0,6 a 1,2 s
gsap.defaults({ ease: 'power3.out', duration: 1 });

// En celulares, la barra del navegador aparece y desaparece al scrollear:
// eso no debe recalcular todo
ScrollTrigger.config({ ignoreMobileResize: true });

const CON_MOVIMIENTO = '(prefers-reduced-motion: no-preference)';

export function iniciarMovimiento() {
  const mm = gsap.matchMedia();

  mm.add(CON_MOVIMIENTO, (contexto) => {
    const scroll = iniciarScroll();
    // El pin va primero: es la sección fijada más arriba y las posiciones de
    // todo lo que viene abajo dependen del espacio que agrega
    const deshacerCaos = iniciarCaos();
    const alAcercarse = crearObservador(contexto);
    iniciarReveals(alAcercarse);
    iniciarMiniUIs(alAcercarse);
    iniciarDemo(alAcercarse);
    iniciarProceso(alAcercarse);
    iniciarSeguridad(alAcercarse);
    iniciarNosotros(alAcercarse);
    return () => {
      alAcercarse.dejar();
      deshacerCaos?.();
      scroll.destruir();
    };
  });

  // Tarjetas de "Así trabajamos" (cabecera de Cómo trabajamos): flotan con parallax
  // en pantallas grandes; en mobile, apiladas, solo aparecen
  const pasos = document.querySelector('.pasos');
  if (pasos) {
    const segun = (iniciar) => (contexto) => {
      const alAcercarse = crearObservador(contexto);
      alAcercarse(pasos, iniciar);
      return () => alAcercarse.dejar();
    };
    mm.add(`${CON_MOVIMIENTO} and (min-width: 1024px)`, segun(parallaxPasos));
    mm.add(`${CON_MOVIMIENTO} and (max-width: 1023px)`, segun(pasosMobile));
  }

  // Interacciones (asterisco, "Nyxum", botones, tarjetas): se rearman si aparece o
  // desaparece el mouse, o si la pantalla cruza el ancho en que la navegación
  // muestra sus links. Van después del resto, en una tarea aparte: no corren las
  // posiciones del pin ni alargan la tarea en la que arranca todo lo demás.
  const condiciones = {
    movimiento: CON_MOVIMIENTO,
    puntero: '(hover: hover) and (pointer: fine)',
    ancho: '(min-width: 900px)',
  };
  setTimeout(() =>
    mm.add(condiciones, (contexto) => {
      const { movimiento, puntero, ancho } = contexto.conditions;
      if (!movimiento) return;
      const alAcercarse = crearObservador(contexto);
      const deshacer = iniciarInteracciones(alAcercarse, contexto, { puntero, ancho });
      // El cursor con el asterisco, solo con mouse
      const deshacerCursor = puntero ? iniciarCursor() : null;
      return () => {
        alAcercarse.dejar();
        deshacer();
        deshacerCursor?.();
      };
    }),
  );

  document.documentElement.classList.add('con-movimiento');
}
