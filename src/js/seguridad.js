// "Tus datos, cuidados" (inicio): cada compromiso tiene una escena chica que se mueve
// mientras se ve y que se repite al pasar el mouse.
//   Acceso mínimo     se revisan los permisos de a uno y se enciende uno solo
//   Lo que escribís   tu mensaje viaja hasta Nexus y la respuesta vuelve; los desvíos
//                     están cortados (la barrera se ilumina cuando el mensaje pasa)
//   Sin cookies       el radar busca, la galleta se tacha y el radar se apaga
// Quietas (sin movimiento, o antes de llegar) muestran su estado final (seguridad.css).

import { gsap } from 'gsap';

export function iniciarSeguridad(alAcercarse) {
  const lista = document.querySelector('[data-compromisos]');
  alAcercarse(lista?.closest('section'), () => {
    const deshacer = [acceso, mensaje, galleta].map((escena) => escena(lista)).filter(Boolean);
    return () => deshacer.forEach((fn) => fn());
  });
}

// Cada escena se mueve solo mientras se ve
const mientrasSeVe = (escena) => ({
  trigger: escena,
  start: 'top bottom',
  end: 'bottom top',
  toggleActions: 'play pause resume pause',
  invalidateOnRefresh: true,
});

// Al pasar el mouse por el compromiso, si la escena está esperando, arranca de nuevo
function repetirAlPasar(compromiso, linea, extra) {
  const alEntrar = (evento) => {
    if (evento.pointerType !== 'mouse') return;
    if (linea.time() >= linea.duration() - 0.05) linea.restart();
    extra?.();
  };
  compromiso.addEventListener('pointerenter', alEntrar);
  return () => compromiso.removeEventListener('pointerenter', alEntrar);
}

/* ---------- Acceso mínimo ---------- */
function acceso(lista) {
  const escena = lista.querySelector('.escena--acceso');
  const activo = escena?.querySelector('.permiso--activo');
  if (!activo) return null;
  const permisos = [...escena.querySelectorAll('.permiso')];
  const nombres = permisos.map((permiso) => permiso.querySelector('.permiso__nombre'));
  const indice = permisos.indexOf(activo);
  const REVISA = 0.18; // segundos entre permiso y permiso

  const linea = gsap.timeline({ repeat: -1, repeatDelay: 2.8, scrollTrigger: mientrasSeVe(escena) });
  linea
    .call(() => activo.classList.remove('permiso--activo'), null, 0)
    .to(nombres, { opacity: 0.35, duration: 0.3 }, 0.1)
    // Se revisa cada permiso, de arriba abajo
    .to(nombres, { opacity: 1, duration: 0.45, stagger: REVISA }, 0.5);
  permisos.forEach((permiso, i) => {
    const momento = 0.5 + i * REVISA;
    if (i === indice) {
      linea.call(() => activo.classList.add('permiso--activo'), null, momento);
    } else {
      // Los que no hacen falta dicen que no
      linea.to(permiso.querySelector('.permiso__llave'), { x: 1.5, duration: 0.05, repeat: 3, yoyo: true, ease: 'none' }, momento);
    }
  });

  const dejar = repetirAlPasar(escena.closest('.compromiso'), linea);
  return () => {
    dejar();
    activo.classList.add('permiso--activo');
  };
}

/* ---------- Lo que nos escribís ---------- */
function mensaje(lista) {
  const escena = lista.querySelector('.escena--mensaje');
  if (!escena) return null;
  const via = escena.querySelector('.mensaje__via');
  const ida = escena.querySelector('.mensaje__sobre--ida');
  const vuelta = escena.querySelector('.mensaje__sobre--vuelta');
  const nexus = escena.querySelector('.mensaje__punta--nexus .asterisco-icono');
  const vos = escena.querySelector('.mensaje__punta--vos');
  const desvios = escena.querySelectorAll('.mensaje__desvio');
  const largo = () => via.offsetWidth;
  const VIAJE = 1.3;

  escena.classList.add('escena--viva');
  gsap.set([ida, vuelta], { autoAlpha: 0 });
  gsap.set(desvios, { opacity: 0.55 });

  const linea = gsap.timeline({ repeat: -1, repeatDelay: 1.4, scrollTrigger: mientrasSeVe(escena) });
  linea
    // Tu mensaje va hasta Nexus
    .set(ida, { x: 0, scale: 1 }, 0)
    .to(ida, { autoAlpha: 1, duration: 0.3 }, 0)
    .to(ida, { x: largo, duration: VIAJE, ease: 'power2.inOut' }, 0)
    .to(desvios, { opacity: 1, duration: 0.25, repeat: 1, yoyo: true }, 0.5)
    .to(ida, { autoAlpha: 0, scale: 0.5, duration: 0.25 }, VIAJE - 0.15)
    // Nexus lo recibe
    .to(nexus, { scale: 1.35, rotation: '+=90', duration: 0.5, ease: 'expo.out' }, VIAJE - 0.1)
    .to(nexus, { scale: 1, duration: 0.5 }, VIAJE + 0.4)
    // y la respuesta vuelve a vos, sin pasar por otro lado
    .set(vuelta, { x: largo, scale: 1 }, VIAJE + 0.3)
    .to(vuelta, { autoAlpha: 1, duration: 0.3 }, VIAJE + 0.3)
    .to(vuelta, { x: 0, duration: VIAJE, ease: 'power2.inOut' }, VIAJE + 0.3)
    .to(desvios, { opacity: 1, duration: 0.25, repeat: 1, yoyo: true }, VIAJE + 0.85)
    .to(vuelta, { autoAlpha: 0, scale: 0.5, duration: 0.25 }, 2 * VIAJE + 0.15)
    .fromTo(vos, { scale: 1 }, { scale: 1.8, duration: 0.25, repeat: 1, yoyo: true, ease: 'power2.out' }, 2 * VIAJE + 0.2);

  const dejar = repetirAlPasar(escena.closest('.compromiso'), linea);
  return () => {
    dejar();
    escena.classList.remove('escena--viva');
  };
}

/* ---------- Sin cookies ni rastreadores ---------- */
function galleta(lista) {
  const escena = lista.querySelector('.escena--galleta');
  if (!escena) return null;
  const radar = escena.querySelector('.radar');
  const cuerpo = escena.querySelector('.galleta');
  const chips = escena.querySelectorAll('.galleta__chip');
  const tachado = escena.querySelector('.galleta__tachado');

  const linea = gsap.timeline({ repeat: -1, repeatDelay: 2.4, scrollTrigger: mientrasSeVe(escena) });
  linea
    // Se destacha: la galleta aparece entera y el radar empieza a buscar
    .to(tachado, { scaleX: 0, duration: 0.35, ease: 'power2.in' }, 0)
    .to(cuerpo, { opacity: 1, duration: 0.4 }, 0.1)
    .fromTo(radar, { scale: 0.35, autoAlpha: 0.9 }, { scale: 1.1, autoAlpha: 0, duration: 1.1, ease: 'power2.out' }, 0.4)
    .fromTo(radar, { scale: 0.35, autoAlpha: 0.9 }, { scale: 1.1, autoAlpha: 0, duration: 1.1, ease: 'power2.out', immediateRender: false }, 1)
    .to(chips, { scale: 1.5, duration: 0.2, stagger: 0.08, repeat: 1, yoyo: true }, 0.5)
    // y Nexus la tacha: sin cookies, el radar se apaga
    .to(tachado, { scaleX: 1, duration: 0.8, ease: 'expo.out' }, 1.9)
    .to(cuerpo, { opacity: 0.45, duration: 0.6 }, 2);

  // Al pasar el mouse, la galleta se desarma un poco y vuelve
  const desarmar = () =>
    gsap.to(chips, {
      x: () => gsap.utils.random(-5, 5),
      y: () => gsap.utils.random(-5, 5),
      duration: 0.35,
      repeat: 1,
      yoyo: true,
      ease: 'power2.out',
      overwrite: 'auto',
    });
  return repetirAlPasar(escena.closest('.compromiso'), linea, desarmar);
}
