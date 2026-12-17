// Demo en 48 horas (inicio): al ritmo del scroll, el reloj cuenta de 0 a 48, el tramo
// se llena con el degradado y el asterisco viaja de una punta a la otra girando.
// Al llegar a las 48 horas se enciende el final ("Ves la demo funcionando").
//
// Todo sale de una sola variable CSS, --avance (de 0 a 1), que demo.css usa en
// transformaciones: el relleno (scaleX), el viajero (translateX) y el giro (rotate).
// Sin movimiento, --avance no está puesta y vale 1: se ve el tramo completo.

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const HORAS = 48;

export function iniciarDemo(alAcercarse) {
  const tramo = document.querySelector('[data-tramo]');
  alAcercarse(tramo?.closest('section'), () => {
    const horas = tramo.querySelector('[data-tramo-horas]');
    const estado = { avance: 0 };
    let escrito = null;

    const pintar = () => {
      const { avance } = estado;
      tramo.style.setProperty('--avance', avance.toFixed(4));
      const hora = String(Math.round(avance * HORAS)).padStart(2, '0');
      if (hora !== escrito) {
        horas.textContent = hora;
        escrito = hora;
      }
      tramo.classList.toggle('tramo--listo', avance > 0.995);
    };

    tramo.classList.add('tramo--animado');
    pintar();
    // El reloj sigue al scroll con un poco de retraso (no salta aunque el scroll sea
    // brusco). No se usa scrub: si ScrollTrigger recalcula posiciones mientras el reloj
    // todavía está alcanzando al scroll (pasa cuando una sección de arriba se dibuja o
    // se deja de dibujar), el scrub queda cortado a mitad de camino (por ejemplo, en 47).
    // Así, después de cada recálculo se vuelve a sincronizar.
    const seguir = (disparador) =>
      gsap.to(estado, { avance: disparador.progress, duration: 0.6, ease: 'power3.out', overwrite: true, onUpdate: pintar });
    ScrollTrigger.create({ trigger: tramo, start: 'top 85%', end: 'bottom 45%', onUpdate: seguir, onRefresh: seguir });

    return () => {
      gsap.killTweensOf(estado);
      tramo.style.removeProperty('--avance');
      tramo.classList.remove('tramo--animado', 'tramo--listo');
      horas.textContent = String(HORAS);
    };
  });
}
