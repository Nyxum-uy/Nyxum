// Cursor propio: un punto que sigue al mouse exacto y, alrededor, el asterisco de Nyxum
// en línea fina con el degradado de marca. El asterisco llega con una demora suave, gira
// lento solo y toma envión con la velocidad del mouse.
//   Sobre links y botones   se agranda, abre los brazos y el punto desaparece
//   Sobre algo arrastrable  se abre más y el punto crece
//   Al apretar              se cierra y da un giro
//   Sobre campos de texto   se esconde y vuelve el cursor de siempre (para ver dónde escribís)
//
// Solo con mouse, con movimiento y sin alto contraste: lo arma movimiento.js.

import { gsap } from 'gsap';

const INTERACTIVOS =
  'a[href], button, summary, label, select, [role="button"], [role="switch"], input[type="checkbox"], input[type="radio"], input[type="submit"]';
const ARRASTRABLES = '[data-cursor="arrastrar"]';
const DE_TEXTO =
  'input:not([type="checkbox"], [type="radio"], [type="submit"], [type="button"], [type="hidden"]), textarea, [contenteditable]';

// 8 brazos iguales con las puntas rectas, como el asterisco del logo
const BRAZOS = Array.from(
  { length: 8 },
  (_, i) => `<g transform="rotate(${i * 45})"><line class="cursor-halo__brazo" x1="5.5" y1="0" x2="14" y2="0" /></g>`,
).join('');

const DIBUJO = `
  <div class="cursor-halo__giro">
    <svg class="cursor-halo__asterisco" viewBox="-16 -16 32 32" focusable="false">
      <defs>
        <linearGradient id="cursor-degradado" gradientUnits="userSpaceOnUse" x1="-14" y1="-14" x2="14" y2="14">
          <stop offset="0" stop-color="#F4502E" />
          <stop offset="0.5" stop-color="#CDB0F2" />
          <stop offset="1" stop-color="#A6E3D8" />
        </linearGradient>
      </defs>
      <g stroke="url(#cursor-degradado)" stroke-width="1.4" stroke-linecap="butt">${BRAZOS}</g>
    </svg>
  </div>`;

const ESCALA = { normal: 1, interactivo: 1.4, arrastrar: 1.6, texto: 0.5 };

export function iniciarCursor() {
  if (window.matchMedia('(forced-colors: active)').matches) return () => {};

  const halo = document.createElement('div');
  halo.className = 'cursor-halo';
  halo.setAttribute('aria-hidden', 'true');
  halo.innerHTML = DIBUJO;
  const punto = document.createElement('div');
  punto.className = 'cursor-punto';
  punto.setAttribute('aria-hidden', 'true');
  document.body.append(halo, punto);

  const giro = halo.querySelector('.cursor-halo__giro');
  const brazos = halo.querySelectorAll('.cursor-halo__brazo');

  gsap.set([halo, punto], { xPercent: -50, yPercent: -50, autoAlpha: 0 });
  const haloX = gsap.quickTo(halo, 'x', { duration: 0.55, ease: 'power3.out' });
  const haloY = gsap.quickTo(halo, 'y', { duration: 0.55, ease: 'power3.out' });
  const puntoX = gsap.quickSetter(punto, 'x', 'px');
  const puntoY = gsap.quickSetter(punto, 'y', 'px');
  const impulso = gsap.quickTo(giro, 'rotation', { duration: 1.4, ease: 'power3.out' });

  let estado = 'normal';
  let visible = false;
  let primera = true;
  let x = 0;
  let y = 0;
  let angulo = 0;

  function mostrar() {
    const ver = visible && estado !== 'texto';
    gsap.to([halo, punto], { autoAlpha: ver ? 1 : 0, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
  }

  function poner(nuevo) {
    if (nuevo === estado) return;
    const antes = estado;
    estado = nuevo;
    const abierto = nuevo === 'interactivo' || nuevo === 'arrastrar';
    gsap.to(halo, { scale: ESCALA[nuevo], duration: 0.7, ease: 'expo.out', overwrite: 'auto' });
    gsap.to(brazos, { x: abierto ? (nuevo === 'arrastrar' ? 4 : 3) : 0, duration: 0.7, ease: 'expo.out', overwrite: 'auto' });
    gsap.to(punto, {
      scale: nuevo === 'interactivo' ? 0 : nuevo === 'arrastrar' ? 1.8 : 1,
      duration: 0.45,
      ease: 'expo.out',
      overwrite: 'auto',
    });
    // Al llegar a algo que se toca, un octavo de vuelta (queda igual: el asterisco tiene 8 brazos)
    if (abierto && antes !== 'interactivo' && antes !== 'arrastrar') {
      angulo += 45;
      impulso(angulo);
    }
    if (nuevo === 'texto' || antes === 'texto') mostrar();
  }

  const alMover = (evento) => {
    if (evento.pointerType === 'touch') {
      if (visible) {
        visible = false;
        mostrar();
      }
      return;
    }
    const dx = evento.clientX - x;
    const dy = evento.clientY - y;
    x = evento.clientX;
    y = evento.clientY;
    puntoX(x);
    puntoY(y);
    if (primera) {
      haloX(x, x);
      haloY(y, y);
      primera = false;
      // El del sistema se esconde recién cuando el propio ya está en pantalla
      document.documentElement.classList.add('con-cursor');
    } else {
      haloX(x);
      haloY(y);
      // Envión: cuanto más rápido se mueve el mouse, más gira
      angulo += Math.min(Math.hypot(dx, dy), 90) * 0.45;
      impulso(angulo);
    }
    if (!visible) {
      visible = true;
      mostrar();
    }
  };

  const alPasar = (evento) => {
    const el = evento.target instanceof Element ? evento.target : null;
    if (!el) return;
    if (el.closest(DE_TEXTO)) poner('texto');
    else if (el.closest(ARRASTRABLES)) poner('arrastrar');
    else if (el.closest(INTERACTIVOS)) poner('interactivo');
    else poner('normal');
  };

  const alApretar = (evento) => {
    if (evento.pointerType === 'touch' || evento.button !== 0) return;
    angulo += 45;
    impulso(angulo);
    gsap.to(giro, { scale: 0.72, duration: 0.25, ease: 'power3.out', overwrite: 'auto' });
  };
  const alSoltar = () => gsap.to(giro, { scale: 1, duration: 0.8, ease: 'expo.out', overwrite: 'auto' });

  const alSalir = () => {
    visible = false;
    mostrar();
  };

  const raiz = document.documentElement;
  window.addEventListener('pointermove', alMover, { passive: true });
  document.addEventListener('pointerover', alPasar, { passive: true });
  window.addEventListener('pointerdown', alApretar, { passive: true });
  window.addEventListener('pointerup', alSoltar, { passive: true });
  raiz.addEventListener('mouseleave', alSalir);

  return () => {
    window.removeEventListener('pointermove', alMover);
    document.removeEventListener('pointerover', alPasar);
    window.removeEventListener('pointerdown', alApretar);
    window.removeEventListener('pointerup', alSoltar);
    raiz.removeEventListener('mouseleave', alSalir);
    gsap.killTweensOf([halo, punto, giro, ...brazos]);
    halo.remove();
    punto.remove();
    raiz.classList.remove('con-cursor');
  };
}
