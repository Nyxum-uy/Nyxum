// La cinta de tareas repetitivas (Qué automatizamos). Se mueve con CSS (cinta.css);
// acá van tres detalles:
//   - el botón para pausarla y seguir (todo lo que se mueve solo tiene que poder frenarse),
//   - se detiene cuando no está en pantalla (ahorra batería),
//   - al scrollear se acelera apenas y vuelve sola a su ritmo.
// Con movimiento reducido la cinta está quieta y no se hace nada.

const REDUCIDO = '(prefers-reduced-motion: reduce)';
const ACELERACION_MAXIMA = 4; // veces su velocidad normal

export function iniciarCinta() {
  const cinta = document.querySelector('[data-cinta]');
  const boton = document.querySelector('[data-cinta-control]');
  if (!cinta || window.matchMedia(REDUCIDO).matches) return;

  // ----- Pausar y seguir -----
  let pausadaAMano = false;
  let fueraDeVista = false;
  const aplicar = () => cinta.classList.toggle('cinta--pausada', pausadaAMano || fueraDeVista);

  boton?.addEventListener('click', () => {
    pausadaAMano = !pausadaAMano;
    boton.setAttribute('aria-pressed', String(pausadaAMano));
    boton.querySelector('[data-cinta-texto]').textContent = pausadaAMano ? 'Seguir la cinta' : 'Pausar la cinta';
    aplicar();
  });

  new IntersectionObserver(([entrada]) => {
    fueraDeVista = !entrada.isIntersecting;
    aplicar();
  }).observe(cinta);

  // ----- Se acelera al scrollear -----
  const animaciones = () => cinta.getAnimations({ subtree: true }).filter((a) => a.animationName === 'cinta-avanza');
  let ritmo = 1;
  let ultimoY = window.scrollY;
  let pedido = 0;

  const frenar = () => {
    // Vuelve a su velocidad de a poco
    ritmo += (1 - ritmo) * 0.08;
    if (Math.abs(ritmo - 1) < 0.01) ritmo = 1;
    animaciones().forEach((a) => a.updatePlaybackRate(ritmo));
    pedido = ritmo === 1 ? 0 : requestAnimationFrame(frenar);
  };

  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      const empuje = Math.min(Math.abs(y - ultimoY) / 12, ACELERACION_MAXIMA - 1);
      ultimoY = y;
      if (fueraDeVista) return;
      ritmo = Math.max(ritmo, 1 + empuje);
      if (!pedido) pedido = requestAnimationFrame(frenar);
    },
    { passive: true },
  );
}
