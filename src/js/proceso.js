// Cómo trabajamos: el proceso paso a paso. Al bajar, la línea se llena con el degradado,
// cada etapa se enciende cuando llegás a ella y (en pantallas anchas) el número grande
// del costado rueda hasta la etapa que estás leyendo.
// Sin movimiento, todo se ve encendido (proceso.css).

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// Una etapa se enciende cuando su título pasa este punto de la pantalla
const LLEGADA = 'top 62%';

export function iniciarProceso(alAcercarse) {
  const lista = document.querySelector('[data-proceso]');
  alAcercarse(lista?.closest('section'), () => {
    const etapas = [...lista.querySelectorAll('.etapa')];
    const numero = document.querySelector('[data-proceso-numero]');
    lista.classList.add('proceso--animado');

    // La línea se llena de la primera etapa a la última
    const linea = { avance: 0 };
    const pintarLinea = () => lista.style.setProperty('--avance', linea.avance.toFixed(4));
    pintarLinea();
    gsap.to(linea, {
      avance: 1,
      ease: 'none',
      onUpdate: pintarLinea,
      scrollTrigger: { trigger: lista, start: LLEGADA, end: 'bottom 62%', scrub: 0.5 },
    });

    // Cada etapa se enciende al llegar y se apaga si volvés a subir
    let mostrado = 0; // índice de la etapa que muestra el número
    const actualizarNumero = () => {
      const activas = etapas.filter((etapa) => etapa.classList.contains('etapa--activa'));
      const indice = Math.max(0, etapas.indexOf(activas.at(-1)));
      if (!numero || indice === mostrado) return;
      const baja = indice > mostrado; // al bajar, el número nuevo entra desde abajo
      const texto = etapas[indice].dataset.numero;
      mostrado = indice;
      gsap
        .timeline({ defaults: { overwrite: 'auto' } })
        .to(numero, { yPercent: baja ? -100 : 100, opacity: 0, duration: 0.25, ease: 'power2.in' })
        .add(() => (numero.textContent = texto))
        .fromTo(numero, { yPercent: baja ? 100 : -100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.7, ease: 'expo.out' });
    };

    etapas.forEach((etapa) => {
      ScrollTrigger.create({
        trigger: etapa,
        start: LLEGADA,
        onEnter: () => {
          etapa.classList.add('etapa--activa');
          actualizarNumero();
        },
        onLeaveBack: () => {
          etapa.classList.remove('etapa--activa');
          actualizarNumero();
        },
        // Si la página carga ya pasada esta etapa (por ejemplo al volver atrás), queda encendida
        onRefresh: (st) => {
          etapa.classList.toggle('etapa--activa', st.scroll() >= st.start);
          actualizarNumero();
        },
      });
    });

    return () => {
      lista.classList.remove('proceso--animado');
      lista.style.removeProperty('--avance');
      etapas.forEach((etapa) => etapa.classList.remove('etapa--activa'));
      if (numero) numero.textContent = etapas[0].dataset.numero;
    };
  });
}
