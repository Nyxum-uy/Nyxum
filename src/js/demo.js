// Demo en 48 horas (inicio): al ritmo del scroll, el reloj cuenta de 0 a 48, el tramo
// se llena con el degradado y el asterisco viaja de una punta a la otra girando.
// Al llegar a las 48 horas se enciende el final ("Ves la demo funcionando").
//
// Todo sale de una sola variable CSS, --avance (de 0 a 1), que demo.css usa en
// transformaciones: el relleno (scaleX), el viajero (translateX) y el giro (rotate).
// Sin movimiento, --avance no está puesta y vale 1: se ve el tramo completo.

import { gsap } from 'gsap';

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
    gsap.to(estado, {
      avance: 1,
      ease: 'none',
      onUpdate: pintar,
      // scrub con retraso: el reloj no salta aunque el scroll sea brusco
      scrollTrigger: { trigger: tramo, start: 'top 85%', end: 'bottom 45%', scrub: 0.6 },
    });

    return () => {
      tramo.style.removeProperty('--avance');
      tramo.classList.remove('tramo--animado', 'tramo--listo');
      horas.textContent = String(HORAS);
    };
  });
}
