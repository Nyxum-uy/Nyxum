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
  // Todo se calcula con el tiempo que pasó, no por cuadro: en una pantalla de 60, 120,
  // 144 o 240 Hz la cinta se acelera y frena igual (con 60 Hz como referencia).
  const CUADRO_60 = 1000 / 60;
  let ritmo = 1;
  let ultimoY = window.scrollY;
  let ultimoScroll = performance.now();
  let pedido = 0;
  let anterior = 0;

  const frenar = (ahora) => {
    // Vuelve a su velocidad de a poco: pierde 8% del envión cada 1/60 de segundo
    const paso = anterior ? Math.min(ahora - anterior, 100) : CUADRO_60;
    anterior = ahora;
    ritmo = 1 + (ritmo - 1) * 0.92 ** (paso / CUADRO_60);
    if (Math.abs(ritmo - 1) < 0.01) ritmo = 1;
    animaciones().forEach((a) => a.updatePlaybackRate(ritmo));
    pedido = ritmo === 1 ? 0 : requestAnimationFrame(frenar);
    if (!pedido) anterior = 0;
  };

  window.addEventListener(
    'scroll',
    (evento) => {
      const ahora = evento.timeStamp; // cuándo pasó (no cuándo se atendió el aviso)
      const y = window.scrollY;
      // Velocidad del scroll (px por cuadro de 60 Hz), sin importar cada cuánto llegan
      // los avisos: a más Hz llegan más seguido y cada uno trae menos movimiento
      const velocidad = (Math.abs(y - ultimoY) / Math.max(ahora - ultimoScroll, 4)) * CUADRO_60;
      ultimoY = y;
      ultimoScroll = ahora;
      if (fueraDeVista) return;
      ritmo = Math.max(ritmo, 1 + Math.min(velocidad / 12, ACELERACION_MAXIMA - 1));
      if (!pedido) pedido = requestAnimationFrame(frenar);
    },
    { passive: true },
  );
}
