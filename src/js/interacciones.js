// Interacciones: el sitio responde, con suavidad, a lo que hacés.
//
//   El asterisco  gira con el scroll (el del logo marca cuánto bajaste), mira hacia
//                 el mouse y da un giro cuando lo tocás o pasás por encima.
//   "Nexus"       en el hero, la banda y el footer, las letras se levantan cerca del
//                 mouse y, al tocar la palabra, hacen una ola.
//   Botones       se acercan apenas al mouse ("imán"). El asterisco que aparece como
//                 nota al pie y el hundirse al apretar son CSS (componentes.css).
//   Tarjetas      un reflejo sigue al mouse por adentro; las de vidrio, además, se
//                 acercan apenas a él.
//   Navegación    en pantallas anchas, un asterisco chico marca en qué sección estás.
//
// Lo que depende del mouse se arma solo si hay uno (hover + puntero fino): en celulares
// queda lo que va con el scroll y con tocar.
//
// Para no pisar a las otras animaciones (la entrada del hero en CSS, los reveals y el
// parallax de GSAP, que usan transform), acá casi todo se mueve con las propiedades
// individuales translate y rotate: el navegador las suma al transform. Siguen siendo
// transformaciones, así que no recalculan el diseño de la página.

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { alAvanzarCaos, progresoCaos } from './asterisco-scroll.js';

// Las tres veces que aparece "Nexus*" en grande.
//   alzada  cuánto sube la letra que tiene el mouse encima (en % de su alto)
//   giro    cuántos grados gira el asterisco mientras la sección pasa con el scroll
const PALABRAS = [
  { seccion: '.hero', logo: '.wordmark', letras: '.wordmark__letra', alzada: 6, giro: 90, desde: 'top top', hasta: 'bottom top' },
  { seccion: '.banda', logo: '.banda__wordmark', letras: '.letra', alzada: 9, giro: 180, desde: 'top bottom', hasta: 'bottom top' },
  { seccion: '.pie', logo: '.pie__wordmark', letras: '.letra', alzada: 14, giro: 135, desde: 'top bottom', hasta: 'max' },
];

// Tarjetas con reflejo, y cuántos px se acercan al mouse como máximo. Se mueven solo
// en el plano: inclinadas en 3D, en pantallas retina el vidrio (backdrop-filter) se
// dibujaba cortado en rectángulos y el texto perdía nitidez. Las de "Para quién" son
// grandes y no se mueven: solo el reflejo.
const TARJETAS = { '.nota': 5, '.paso': 7, '.publico': 0 };

// Desde qué avance de "Del caos al nexo" el asterisco está completo (los círculos ya
// se apagaron) y puede girar sin despegarse de ellos
const CAOS_COMPLETO = 0.66;

/**
 * Arma todas las interacciones y devuelve la función que las deshace.
 *   alAcercarse  de al-acercarse.js: arma cada sección cuando se está por ver
 *   contexto     el de gsap.matchMedia, para registrar lo que se crea más tarde
 *   puntero      hay un mouse (o similar) que puede pasar por encima de las cosas
 *   ancho        pantalla de 900 px o más: la navegación muestra sus links
 */
export function iniciarInteracciones(alAcercarse, contexto, { puntero, ancho }) {
  const limpiar = crearLimpieza();
  const entorno = { puntero, limpiar, contexto };

  // Navegación: el asterisco del logo da una vuelta entera a lo largo de la página
  const logo = document.querySelector('.nav__logo');
  const giroLogo = crearGiro(logo?.querySelector('.asterisco-icono'), limpiar);
  const seccionActual = ancho ? indicadorDeSeccion(entorno) : null;
  const alScrollear = (st) => {
    giroLogo?.scroll(st.progress * 360);
    seccionActual?.elegir(st.scroll());
  };
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: alScrollear,
    onRefresh: (st) => {
      alScrollear(st);
      seccionActual?.reubicar();
    },
  });
  if (puntero && giroLogo) limpiar.escuchar(logo, 'pointerenter', siEsMouse(() => giroLogo.vuelta(90)));

  for (const datos of PALABRAS) {
    const seccion = document.querySelector(datos.seccion);
    alAcercarse(seccion, () => palabraDeMarca(seccion, datos, entorno));
  }

  parallaxHero();
  asteriscoDelCaos(entorno);

  if (puntero) {
    document.querySelectorAll('.boton').forEach((boton) => iman(boton, entorno));
    for (const [selector, maximo] of Object.entries(TARJETAS)) {
      document.querySelectorAll(selector).forEach((tarjeta) => conReflejo(tarjeta, maximo, entorno));
    }
    // Asteriscos chicos que dan un giro cuando pasás por encima
    giraAlPasar('.nota', '.nota__titulo .asterisco-icono', entorno);
    giraAlPasar('.pildora-icono', '.asterisco-icono', entorno);
    brilloDelPie(entorno);
  }

  return limpiar;
}

// ---------------------------------------------------------------------------
// "Nexus*" grande
// ---------------------------------------------------------------------------

/**
 * El asterisco gira al pasar la sección y mira hacia el mouse; las letras se
 * levantan cerca del mouse; al tocar la palabra, ola de letras y giro.
 */
function palabraDeMarca(seccion, datos, { puntero, limpiar }) {
  const logo = seccion.querySelector(datos.logo);
  const giro = crearGiro(logo?.querySelector('.asterisco-icono'), limpiar);
  if (!giro) return;

  // Las letras de la banda y del footer las separa reveals.js: se buscan cuando hacen falta
  const letras = () => [...logo.querySelectorAll(datos.letras)];

  const alScrollear = (st) => giro.scroll(st.progress * datos.giro);
  ScrollTrigger.create({ trigger: seccion, start: datos.desde, end: datos.hasta, onUpdate: alScrollear, onRefresh: alScrollear });

  limpiar.escuchar(logo, 'click', () => {
    ola(letras());
    giro.vuelta(90);
  });

  if (!puntero) return;

  // Dónde está cada letra (en coordenadas de la página). Se mide al primer movimiento
  // y se vuelve a medir después de un scroll o de cambiar el tamaño de la ventana.
  let medidas = null;
  const olvidar = () => (medidas = null);
  const medir = () => {
    const arriba = window.scrollY;
    const caja = logo.getBoundingClientRect();
    medidas = {
      centro: caja.left + caja.width / 2,
      ancho: caja.width,
      letras: letras().map((letra) => {
        const r = letra.getBoundingClientRect();
        return {
          capa: desplazable(letra, limpiar, '%'),
          x: r.left + r.width / 2,
          y: arriba + r.top + r.height / 2,
          radio: r.width * 1.2,
        };
      }),
    };
  };
  limpiar.escuchar(window, 'scroll', olvidar, { passive: true });
  limpiar.escuchar(window, 'resize', olvidar);

  limpiar.escuchar(
    seccion,
    'pointermove',
    siEsMouse((evento) => {
      if (!medidas) medir();
      const y = window.scrollY + evento.clientY;
      for (const letra of medidas.letras) {
        // Campana: sube mucho la letra de abajo del mouse y apenas las vecinas
        const dx = (evento.clientX - letra.x) / letra.radio;
        const dy = ((y - letra.y) * 0.6) / letra.radio;
        letra.capa.y(-datos.alzada * Math.exp(-(dx * dx + dy * dy)));
      }
      giro.puntero(gsap.utils.clamp(-30, 30, ((evento.clientX - medidas.centro) / medidas.ancho) * 60));
    }),
  );

  limpiar.escuchar(seccion, 'pointerleave', () => {
    medidas?.letras.forEach((letra) => letra.capa.y(0));
    giro.puntero(0);
    olvidar();
  });
}

/** Ola: las letras saltan una detrás de otra y caen. */
function ola(letras) {
  // Si todavía están entrando (reveals.js) o ya están ondeando, se espera
  if (!letras.length || letras.some((letra) => gsap.isTweening(letra))) return;
  gsap.to(letras, {
    yPercent: -12,
    duration: 0.4,
    ease: 'power2.out',
    stagger: { each: 0.06, yoyo: true, repeat: 1 },
    // Con stagger de ida y vuelta, clearProps no se aplica: se limpia al final
    onComplete: () => gsap.set(letras, { clearProps: 'transform' }),
  });
}

// ---------------------------------------------------------------------------
// Navegación: la sección en la que estás
// ---------------------------------------------------------------------------

/**
 * Un asterisco chico debajo del link de la sección en la que estás. Al pasar el mouse
 * (o el foco del teclado) por otro link, va hacia ese. Se mueve rodando.
 */
function indicadorDeSeccion({ puntero, limpiar }) {
  const pildora = document.querySelector('.nav__pildora');
  const lista = pildora?.querySelector('.nav__links');
  const links = [...(lista?.querySelectorAll('a[href^="#"]') ?? [])];
  const secciones = links.map((link) => document.querySelector(link.getAttribute('href')));
  if (!links.length || secciones.includes(null)) return null;

  const indicador = document.createElement('span');
  indicador.className = 'nav__indicador';
  indicador.setAttribute('aria-hidden', 'true');
  pildora.append(indicador);

  // Rueda: cuanto más se desplaza, más gira
  const posicion = { x: 0 };
  const ponerX = gsap.quickSetter(indicador, 'x', 'px');
  const ponerGiro = gsap.quickSetter(indicador, 'rotation', 'deg');
  const ir = gsap.quickTo(posicion, 'x', {
    duration: 0.9,
    ease: 'expo.out',
    onUpdate: () => {
      ponerX(posicion.x);
      ponerGiro(posicion.x * 1.5);
    },
  });

  // Cada sección empieza cuando su borde de arriba pasa la mitad de la pantalla
  const comienzos = secciones.map((seccion) => ScrollTrigger.create({ trigger: seccion, start: 'top 50%' }));

  let activo = null; // link de la sección en la que estás
  let encima = null; // link que tiene el mouse o el foco
  let mostrado = null; // link debajo del que está el indicador

  // offsetLeft: la posición sin contar la escala de la píldora compacta
  const centro = (link) => link.offsetLeft + link.offsetWidth / 2;

  const actualizar = () => {
    const link = encima ?? activo;
    if (link === mostrado) return;
    if (!link) {
      gsap.to(indicador, { autoAlpha: 0, scale: 0.3, duration: 0.5, overwrite: 'auto' });
    } else if (!mostrado) {
      // Aparece en su lugar, sin viajar desde el anterior
      ir(centro(link), centro(link));
      gsap.fromTo(indicador, { autoAlpha: 0, scale: 0.3 }, { autoAlpha: 1, scale: 1, duration: 0.7, ease: 'back.out(2.5)', overwrite: 'auto' });
    } else {
      ir(centro(link));
    }
    mostrado = link;
  };

  const sobre = (link) => () => {
    encima = link;
    actualizar();
  };
  links.forEach((link) => {
    if (puntero) limpiar.escuchar(link, 'pointerenter', sobre(link));
    limpiar.escuchar(link, 'focus', sobre(link));
    limpiar.escuchar(link, 'blur', sobre(null));
  });
  if (puntero) limpiar.escuchar(lista, 'pointerleave', sobre(null));

  limpiar.despues(() => {
    gsap.killTweensOf([posicion, indicador]);
    indicador.remove();
    links.forEach((link) => link.removeAttribute('data-activo'));
  });

  return {
    /** y: el scroll actual. Marca el link de la última sección que ya empezó. */
    elegir(y) {
      let nuevo = null;
      comienzos.forEach((comienzo, i) => {
        if (y >= comienzo.start) nuevo = links[i];
      });
      if (nuevo !== activo) {
        activo?.removeAttribute('data-activo');
        nuevo?.setAttribute('data-activo', '');
        activo = nuevo;
      }
      actualizar();
    },
    /** Si cambió el ancho de la ventana, los links pueden haberse movido. */
    reubicar() {
      if (mostrado) ir(centro(mostrado));
    },
  };
}

// ---------------------------------------------------------------------------
// Hero y "Del caos al nexo"
// ---------------------------------------------------------------------------

/** Al bajar, el contenido del hero se queda un poco atrás: da profundidad. */
function parallaxHero() {
  const hero = document.querySelector('.hero');
  const contenido = hero?.querySelector('.hero__contenido');
  if (!contenido) return;
  gsap.to(contenido, {
    y: () => window.innerHeight * 0.14,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
  });
}

/**
 * Cuando el asterisco de "Del caos al nexo" ya está formado, mira hacia el mouse
 * y, si lo tocás, da un giro. Mientras se forma no se mueve: los círculos tienen
 * que llegar justo a la punta de cada brazo.
 */
function asteriscoDelCaos({ puntero, limpiar }) {
  const caos = document.querySelector('.caos--animado');
  const nexo = caos?.querySelector('.caos__nexo');
  const giro = crearGiro(nexo?.querySelector('.caos__asterisco'), limpiar);
  if (!giro) return;

  let completo = 0; // de 0 (formándose) a 1 (completo)
  let hacia = 0; // grados hacia el mouse
  const seguir = () => giro.puntero(hacia * completo);
  const avanzar = (progreso) => {
    const nuevo = gsap.utils.clamp(0, 1, (progreso - CAOS_COMPLETO) / 0.08);
    if (nuevo === completo) return;
    completo = nuevo;
    seguir();
  };
  avanzar(progresoCaos());
  limpiar.despues(alAvanzarCaos(avanzar));

  // Los círculos (ya invisibles) quedan encima del asterisco: se mira dónde fue el toque
  limpiar.escuchar(caos, 'click', (evento) => {
    if (completo < 1) return;
    const caja = nexo.getBoundingClientRect();
    const adentro =
      evento.clientX >= caja.left && evento.clientX <= caja.right && evento.clientY >= caja.top && evento.clientY <= caja.bottom;
    if (adentro) giro.vuelta(90);
  });

  if (!puntero) return;
  limpiar.escuchar(
    caos,
    'pointermove',
    siEsMouse((evento) => {
      const caja = nexo.getBoundingClientRect();
      hacia = gsap.utils.clamp(-1, 1, (evento.clientX - (caja.left + caja.width / 2)) / caja.width) * 30;
      seguir();
    }),
  );
  limpiar.escuchar(caos, 'pointerleave', () => {
    hacia = 0;
    seguir();
  });
}

// ---------------------------------------------------------------------------
// Solo con mouse
// ---------------------------------------------------------------------------

/** El botón se acerca apenas al mouse, y su texto un poco más. */
function iman(boton, { limpiar }) {
  const capa = desplazable(boton, limpiar);
  const texto = boton.querySelector('.boton__texto');
  const capaTexto = texto && desplazable(texto, limpiar);
  let caja = null; // se mide al entrar: si se midiera mientras se mueve, se perseguiría solo

  limpiar.escuchar(
    boton,
    'pointermove',
    siEsMouse((evento) => {
      caja ??= boton.getBoundingClientRect();
      const nx = ((evento.clientX - caja.left) / caja.width) * 2 - 1;
      const ny = ((evento.clientY - caja.top) / caja.height) * 2 - 1;
      capa.x(nx * 6);
      capa.y(ny * 4);
      capaTexto?.x(nx * 3);
      capaTexto?.y(ny * 2);
    }),
  );
  limpiar.escuchar(boton, 'pointerleave', () => {
    caja = null;
    capa.x(0);
    capa.y(0);
    capaTexto?.x(0);
    capaTexto?.y(0);
  });
}

/** La tarjeta se acerca apenas al mouse (hasta `maximo` px; 0: no se mueve) y un reflejo lo sigue por adentro. */
function conReflejo(tarjeta, maximo, { limpiar, contexto }) {
  const capa = maximo ? desplazable(tarjeta, limpiar) : null;
  let reflejo = null; // se crea la primera vez que pasa el mouse
  let caja = null; // se mide al entrar: si se midiera mientras se mueve, se perseguiría sola

  const crearReflejo = () =>
    contexto.add(() => {
      const elemento = document.createElement('span');
      elemento.className = 'reflejo';
      elemento.setAttribute('aria-hidden', 'true');
      tarjeta.append(elemento);
      tarjeta.classList.add('con-reflejo');
      limpiar.despues(() => {
        gsap.killTweensOf(elemento);
        elemento.remove();
        tarjeta.classList.remove('con-reflejo');
      });
      const vars = { duration: 0.5, ease: 'power3.out' };
      reflejo = { x: gsap.quickTo(elemento, 'x', vars), y: gsap.quickTo(elemento, 'y', vars) };
    });

  limpiar.escuchar(
    tarjeta,
    'pointerenter',
    siEsMouse((evento) => {
      if (!reflejo) crearReflejo();
      caja = tarjeta.getBoundingClientRect();
      // El reflejo aparece donde entró el mouse
      reflejo.x(evento.clientX - caja.left, evento.clientX - caja.left);
      reflejo.y(evento.clientY - caja.top, evento.clientY - caja.top);
    }),
  );

  limpiar.escuchar(
    tarjeta,
    'pointermove',
    siEsMouse((evento) => {
      if (!caja) return;
      const x = evento.clientX - caja.left;
      const y = evento.clientY - caja.top;
      capa?.x((x / caja.width - 0.5) * 2 * maximo);
      capa?.y((y / caja.height - 0.5) * 2 * maximo);
      reflejo.x(x);
      reflejo.y(y);
    }),
  );

  limpiar.escuchar(tarjeta, 'pointerleave', () => {
    caja = null;
    capa?.x(0);
    capa?.y(0);
  });
}

/** El asterisco de adentro da un giro cada vez que el mouse entra. */
function giraAlPasar(selector, asterisco, { limpiar }) {
  document.querySelectorAll(selector).forEach((elemento) => {
    const giro = crearGiro(elemento.querySelector(asterisco), limpiar);
    if (giro) limpiar.escuchar(elemento, 'pointerenter', siEsMouse(() => giro.vuelta(90)));
  });
}

/** El resplandor del footer sigue al mouse de costado, con retraso. */
function brilloDelPie({ limpiar }) {
  const pie = document.querySelector('.pie');
  if (!pie) return;
  const brillo = { x: 0 };
  const ir = gsap.quickTo(brillo, 'x', {
    duration: 1.6,
    ease: 'power3.out',
    onUpdate: () => pie.style.setProperty('--brillo-x', `${brillo.x.toFixed(1)}px`),
  });
  limpiar.escuchar(pie, 'pointermove', siEsMouse((evento) => ir((evento.clientX / window.innerWidth - 0.5) * window.innerWidth * 0.16)));
  limpiar.escuchar(pie, 'pointerleave', () => ir(0));
  limpiar.despues(() => {
    gsap.killTweensOf(brillo);
    pie.style.removeProperty('--brillo-x');
  });
}

// ---------------------------------------------------------------------------
// Herramientas
// ---------------------------------------------------------------------------

/**
 * Giro de un asterisco, como suma de tres partes: lo que va con el scroll, lo que
 * sigue al mouse y las vueltas al tocarlo. Se escribe en la propiedad rotate.
 * Devuelve null si no hay elemento.
 */
function crearGiro(elemento, limpiar) {
  if (!elemento) return null;
  const partes = { scroll: 0, puntero: 0, vueltas: 0 };
  let destinoVueltas = 0;
  let escrito = '0.00deg'; // sin estilo puesto, el giro es 0
  let seguirPuntero = null;

  const pintar = () => {
    const valor = `${(partes.scroll + partes.puntero + partes.vueltas).toFixed(2)}deg`;
    if (valor === escrito) return;
    elemento.style.rotate = valor;
    escrito = valor;
  };

  limpiar.despues(() => {
    gsap.killTweensOf(partes);
    elemento.style.rotate = '';
  });

  return {
    scroll(grados) {
      partes.scroll = grados;
      pintar();
    },
    puntero(grados) {
      seguirPuntero ??= gsap.quickTo(partes, 'puntero', { duration: 1.2, ease: 'power3.out', onUpdate: pintar });
      seguirPuntero(grados);
    },
    // Con 8 brazos, 90° lo dejan igual que antes: siempre termina derecho
    vuelta(grados = 90) {
      destinoVueltas += grados;
      gsap.to(partes, { vueltas: destinoVueltas, duration: 1.4, ease: 'expo.out', overwrite: 'auto', onUpdate: pintar });
    },
  };
}

const capas = new WeakMap();

/**
 * Desplazamiento suave con la propiedad translate (en px o en % del propio elemento).
 * Devuelve { x, y }: funciones que llevan el valor hacia un destino (gsap.quickTo).
 */
function desplazable(elemento, limpiar, unidad = 'px') {
  if (capas.has(elemento)) return capas.get(elemento);
  const valores = { x: 0, y: 0 };
  const pintar = () => {
    elemento.style.translate = `${valores.x.toFixed(2)}${unidad} ${valores.y.toFixed(2)}${unidad}`;
  };
  const vars = { duration: 0.7, ease: 'power3.out', onUpdate: pintar };
  const capa = { x: gsap.quickTo(valores, 'x', vars), y: gsap.quickTo(valores, 'y', vars) };
  capas.set(elemento, capa);
  limpiar.despues(() => {
    gsap.killTweensOf(valores);
    elemento.style.translate = '';
    capas.delete(elemento);
  });
  return capa;
}

/** Envuelve un manejador de eventos para que ignore los toques en pantallas táctiles. */
function siEsMouse(manejador) {
  return (evento) => {
    if (evento.pointerType !== 'touch') manejador(evento);
  };
}

/** Junta lo que hay que deshacer (escuchas, estilos, elementos) cuando se apaga el movimiento. */
function crearLimpieza() {
  const tareas = [];
  const limpiar = () => {
    while (tareas.length) tareas.pop()();
  };
  limpiar.despues = (tarea) => tareas.push(tarea);
  limpiar.escuchar = (elemento, tipo, manejador, opciones) => {
    elemento.addEventListener(tipo, manejador, opciones);
    tareas.push(() => elemento.removeEventListener(tipo, manejador, opciones));
  };
  return limpiar;
}
