// Mini-interfaces animadas (hechas en HTML/CSS, ver index.html).
// Qué automatizamos: cada una muestra su tarea "haciéndose sola" en loop suave,
// y solo corre mientras está en pantalla.
// Para quién: los paneles entran de costado con el scroll.
// Sin JavaScript o con movimiento reducido, se ven en su estado final.

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { yaPaso } from './al-acercarse.js';

const PAUSA_FINAL = 2.6; // segundos que se queda el resultado antes de repetir

const ANIMACIONES = {
  'celda--reservas': agenda,
  'celda--reportes': reporte,
  'celda--mensajes': bandeja,
  'celda--planillas': planilla,
};

/** alAcercarse viene de al-acercarse.js: cada sección se arma cuando se está por ver. */
export function iniciarMiniUIs(alAcercarse) {
  alAcercarse(document.querySelector('.automatiza'), (seccion) => {
    for (const [clase, crear] of Object.entries(ANIMACIONES)) {
      const celda = seccion.querySelector(`.${clase}`);
      if (celda) enPantalla(celda, crear(celda.querySelector('.mini')));
    }
  });

  const publicos = document.querySelector('.publicos');
  alAcercarse(publicos?.closest('section'), panelesParaQuien);
}

/** Corre el loop solo mientras la celda está en pantalla. */
function enPantalla(celda, tl) {
  ScrollTrigger.create({
    trigger: celda,
    start: 'top 80%',
    end: 'bottom top',
    onToggle: (self) => (self.isActive ? tl.play() : tl.pause()),
  });
}

/** Loop con una pausa al final mostrando el resultado. */
function loop() {
  return gsap.timeline({ paused: true, repeat: -1, defaults: { ease: 'power3.out', duration: 0.6 } });
}

const aparecer = { opacity: 1, y: 0 };
const pop = { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(2)' };

/** Reservas: se confirma un turno y sale el mail al cliente. */
function agenda(mini) {
  const marca = mini.querySelector('.agenda__marca');
  const aviso = mini.querySelector('.mini__aviso');
  const chip = aviso.querySelector('.chip');

  return loop()
    .fromTo(marca, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, ease: 'back.out(1.8)' }, 0.5)
    .fromTo(aviso, { opacity: 0, y: 12 }, aparecer, '+=0.35')
    .fromTo(chip, { opacity: 0, scale: 0.6 }, pop, '+=0.35')
    .to([marca, aviso], { opacity: 0, duration: 0.5, ease: 'power2.in' }, `+=${PAUSA_FINAL}`);
}

/** Reportes: las barras de la semana se arman y el reporte le llega al dueño. */
function reporte(mini) {
  const barras = mini.querySelectorAll('.barras span');
  const aviso = mini.querySelector('.mini__aviso');
  const chip = aviso.querySelector('.chip');

  return loop()
    .fromTo(barras, { scaleY: 0 }, { scaleY: 1, duration: 0.9, stagger: 0.08 }, 0.3)
    .fromTo(aviso, { opacity: 0, y: 12 }, aparecer, '-=0.2')
    .fromTo(chip, { opacity: 0, scale: 0.6 }, pop, '+=0.35')
    .to(barras, { scaleY: 0, duration: 0.5, stagger: 0.03, ease: 'power2.in' }, `+=${PAUSA_FINAL}`)
    .to(aviso, { opacity: 0, duration: 0.4, ease: 'power2.in' }, '<');
}

/** Mails: la bandeja se ordena sola (lo importante sube) y se responde. */
function bandeja(mini) {
  const lista = mini.querySelector('.bandeja');
  const [importante, ...resto] = mini.querySelectorAll('.bandeja__fila');
  const chips = mini.querySelectorAll('.bandeja .chip');

  return loop()
    .fromTo(lista, { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0)
    // Arranca desordenada: el reclamo abajo de todo, los demás un lugar más arriba
    .fromTo(importante, { yPercent: 300 }, { yPercent: 0, duration: 1, ease: 'power3.inOut' }, 0.7)
    .fromTo(resto, { yPercent: -100 }, { yPercent: 0, duration: 1, ease: 'power3.inOut' }, '<')
    .fromTo(chips, { opacity: 0, scale: 0.6 }, { ...pop, stagger: 0.3 }, '+=0.1')
    .to(lista, { opacity: 0, duration: 0.5, ease: 'power2.in' }, `+=${PAUSA_FINAL}`);
}

/** Planillas: la fila nueva se completa sola, celda por celda. */
function planilla(mini) {
  const nuevas = mini.querySelectorAll('.planilla__nueva');
  const stock = nuevas[1];

  return loop()
    .fromTo(nuevas, { opacity: 0, x: -8 }, { opacity: 1, x: 0, stagger: 0.35 }, 0.5)
    .fromTo(stock, { textContent: 0 }, { ...contar(stock), duration: 0.8 }, '<0.35')
    .to(nuevas, { opacity: 0, duration: 0.5, ease: 'power2.in' }, `+=${PAUSA_FINAL}`);
}

/** Tween de un número que cuenta hasta el valor que tiene escrito en el HTML. */
function contar(elemento) {
  return { textContent: Number(elemento.textContent), snap: { textContent: 1 }, ease: 'power2.out' };
}

/** Para quién: el panel entra de costado y sus datos se completan una vez. */
function panelesParaQuien(seccion) {
  seccion.querySelectorAll('.publico').forEach((tarjeta) => {
    const panel = tarjeta.querySelector('.publico__panel');
    if (!panel) return;

    // Parallax lateral: el panel asoma desde el borde y llega a su lugar
    gsap.fromTo(
      panel,
      { xPercent: 22 },
      {
        xPercent: 0,
        ease: 'none',
        scrollTrigger: { trigger: tarjeta, start: 'top bottom', end: 'center 55%', scrub: 0.6 },
      },
    );

    if (yaPaso(panel)) return; // si ya quedó arriba, sus datos quedan completos

    const tl = gsap.timeline({ scrollTrigger: { trigger: panel, start: 'clamp(top 85%)', once: true } });

    // Números que cuentan desde cero
    panel.querySelectorAll('.resumen__numero').forEach((numero) => {
      tl.fromTo(numero, { textContent: 0 }, { ...contar(numero), duration: 1.2 }, 0);
    });

    // Pasos del flujo que se tildan en orden
    const checks = panel.querySelectorAll('.flujo__check');
    if (checks.length) tl.from(checks, { opacity: 0, scale: 0.4, duration: 0.5, ease: 'back.out(2)', stagger: 0.35, clearProps: 'all' }, 0.2);

    const chip = panel.querySelector('.mini__aviso .chip');
    if (chip) tl.from(chip, { opacity: 0, scale: 0.6, duration: 0.5, ease: 'back.out(2)', clearProps: 'all' }, 0.9);
  });
}
