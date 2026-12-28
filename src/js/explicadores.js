// "Cómo trabajamos" y "Qué automatizamos" en el inicio: cada renglón se abre ahí mismo
// con una explicación corta y una animación que se puede manejar.
//   Recorrido   los pasos sobre una línea: se tocan o se arrastra el asterisco
//   Comparador  una tarea hecha "A mano" contra "Automático"
//
// No usa GSAP (animaciones del navegador y transiciones CSS), así que funciona desde
// que carga la página. Con movimiento reducido todo queda quieto, pero igual se puede
// tocar y cambiar. Sin JavaScript, los renglones se abren igual (details) con su texto.

const EXPO = 'cubic-bezier(0.19, 1, 0.22, 1)';
const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const limitar = (valor, min, max) => Math.min(max, Math.max(min, valor));

export function iniciarExplicadores() {
  const lista = document.querySelector('[data-indice]');
  if (!lista) return;
  const items = [...lista.querySelectorAll('.indice__item')];
  const seccion = lista.closest('section');

  items.forEach((item) => {
    const recorrido = item.querySelector('[data-recorrido]');
    const comparador = item.querySelector('[data-comparador]');
    const widget = recorrido ? iniciarRecorrido(recorrido) : comparador ? iniciarComparador(comparador) : null;

    // Con movimiento reducido también pasa por acá: no se anima nada, pero el renglón
    // que tocaste igual queda en su lugar aunque se cierre el de arriba
    item.querySelector('summary').addEventListener('click', (evento) => {
      evento.preventDefault();
      alternar(item, items, seccion, !reducido());
    });

    item.addEventListener('toggle', () => {
      if (item.open) {
        widget?.abrir();
        // Ya se entendió que se tocan: los aros de los círculos paran (indice.css)
        lista.classList.add('indice__lista--usada');
      } else {
        widget?.cerrar();
      }
    });
  });
}

/* ---------- Abrir y cerrar con movimiento ----------
   Al abrirse un renglón, lo que está debajo se corre: en vez de saltar, viaja hasta su
   lugar nuevo (FLIP: se mide antes y después y se anima la diferencia). El renglón que
   tocaste queda quieto en la pantalla aunque se cierre el otro. */
let ocupado = false;
const viajes = new Set();

function alternar(item, items, seccion, animar) {
  if (ocupado) return;
  const panel = item.querySelector('.indice__panel');

  if (item.open && !animar) {
    mover(item, items, seccion, () => (item.open = false), false);
    return;
  }

  if (item.open) {
    ocupado = true;
    const salida = panel.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'translateY(-0.5rem)' },
      ],
      { duration: 220, easing: 'ease-in', fill: 'forwards' },
    );
    salida.onfinish = () => {
      mover(item, items, seccion, () => (item.open = false), true);
      salida.cancel();
      ocupado = false;
    };
    return;
  }

  mover(item, items, seccion, () => {
    // name="indice" ya cierra el otro; esto es para navegadores que no lo hacen
    items.forEach((otro) => {
      if (otro !== item) otro.open = false;
    });
    item.open = true;
  }, animar);
  if (animar) {
    entrar(panel);
    setTimeout(() => mostrarAbierto(item, true), 120);
  } else {
    mostrarAbierto(item, false);
  }
}

// Si lo que se abrió queda abajo de la pantalla, la página baja suave hasta mostrarlo
// (sin que el renglón pase por debajo de la navegación)
const DEBAJO_DE_LA_NAV = 96;
const MARGEN_ABAJO = 32;

function mostrarAbierto(item, suave) {
  if (!item.open) return;
  const caja = item.getBoundingClientRect();
  const sobra = caja.bottom - (window.innerHeight - MARGEN_ABAJO);
  const bajar = Math.min(sobra, caja.top - DEBAJO_DE_LA_NAV);
  if (bajar <= 1) return;
  const destino = window.scrollY + bajar;
  if (!suave) return window.scrollTo({ top: destino, behavior: 'instant' });
  // Con el scroll suave (Lenis) en marcha, lo hace él (js/scroll.js); si no, el navegador
  const pedido = new CustomEvent('nyxum:desplazar', { detail: { y: destino }, cancelable: true });
  if (document.dispatchEvent(pedido)) window.scrollTo({ top: destino, behavior: 'smooth' });
}

function mover(item, items, seccion, cambiar, animar) {
  const resumen = item.querySelector('summary');
  const movibles = [...items.filter((otro) => otro !== item), ...hermanosDebajo(seccion)];

  // Antes: dónde se ve cada cosa (con el viaje anterior incluido, si todavía iba)
  const antes = movibles.map((el) => el.getBoundingClientRect().top);
  const resumenAntes = resumen.getBoundingClientRect().top;
  viajes.forEach((viaje) => viaje.cancel());
  viajes.clear();

  // Sin el "anclaje" del navegador: la compensación la hacemos acá, una sola vez
  const raiz = document.documentElement;
  raiz.style.overflowAnchor = 'none';
  // Las secciones que todavía no se dibujaron (content-visibility) reservan un alto
  // estimado. Si la compensación acerca una de las de arriba, se dibuja con su alto real
  // y todo salta (Safari no corrige esos saltos solo). Se dibujan todas ahora, en la
  // misma tarea: el cambio entra en la compensación y no se llega a ver.
  // (ScrollTrigger recalcula después de cada desplegable: js/scroll.js)
  raiz.classList.add('sin-diferir');
  cambiar();

  const corrimiento = resumen.getBoundingClientRect().top - resumenAntes;
  if (Math.abs(corrimiento) > 0.5) window.scrollBy({ top: corrimiento, behavior: 'instant' });

  if (animar) movibles.forEach((el, i) => {
    const diferencia = antes[i] - el.getBoundingClientRect().top;
    if (Math.abs(diferencia) < 1) return;
    const viaje = el.animate([{ transform: `translateY(${diferencia}px)` }, { transform: 'none' }], {
      duration: 800,
      easing: EXPO,
      composite: 'add',
    });
    viajes.add(viaje);
    viaje.onfinish = () => viajes.delete(viaje);
  });

  requestAnimationFrame(() => requestAnimationFrame(() => (raiz.style.overflowAnchor = '')));
}

// Lo que viene después del índice: el resto de las secciones y el footer
function hermanosDebajo(seccion) {
  const lista = [];
  for (let el = seccion?.nextElementSibling; el; el = el.nextElementSibling) lista.push(el);
  const pie = document.querySelector('body > footer, .pie');
  if (pie) lista.push(pie);
  return lista;
}

// El contenido del renglón abierto entra escalonado, de borroso a nítido
function entrar(panel) {
  [...panel.children].forEach((hijo, i) =>
    hijo.animate(
      [
        { opacity: 0, transform: 'translateY(1rem)', filter: 'blur(6px)' },
        { opacity: 1, transform: 'none', filter: 'blur(0)' },
      ],
      { duration: 900, delay: 60 + i * 80, easing: EXPO, fill: 'backwards' },
    ),
  );
}

/* ---------- Recorrido: cómo trabajamos ---------- */
const PASOS = [
  {
    icono: 'lupa',
    animacion: 'buscar',
    titulo: 'Diagnóstico',
    frase: 'Nos contás el problema y vemos cómo lo hacen hoy.',
  },
  {
    icono: 'asterisco',
    animacion: 'girar',
    titulo: 'Demo en 48 horas',
    frase: 'Te mostramos una demo funcionando, armada con tu problema. Sin costo.',
  },
  {
    icono: 'lapiz',
    animacion: 'dibujar',
    titulo: 'Diseño',
    frase: 'Te proponemos la solución en lenguaje claro, con tiempos y costo.',
  },
  {
    icono: 'engranaje',
    animacion: 'girar',
    titulo: 'Construcción y pruebas',
    frase: 'La programamos y la probamos a fondo antes de entregarla.',
  },
  {
    icono: 'check',
    animacion: 'marcar',
    titulo: 'Entrega y acompañamiento',
    frase: 'La dejamos andando y te enseñamos a usarla.',
  },
];
const CADA_PASO = 2000; // ms entre paso y paso cuando se reproduce solo

function iniciarRecorrido(raiz) {
  const pista = raiz.querySelector('[data-recorrido-pista]');
  const viajero = raiz.querySelector('.recorrido__viajero');
  const paradas = [...raiz.querySelectorAll('.recorrido__parada')];
  const dibujo = raiz.querySelector('[data-recorrido-dibujo]');
  const icono = raiz.querySelector('[data-recorrido-icono]');
  const texto = raiz.querySelector('[data-recorrido-texto]');
  const titulo = raiz.querySelector('[data-recorrido-titulo]');
  const frase = raiz.querySelector('[data-recorrido-frase]');
  const boton = raiz.querySelector('[data-recorrido-reproducir]');
  const botonIcono = raiz.querySelector('[data-recorrido-reproducir-icono]');
  const botonTexto = raiz.querySelector('[data-recorrido-reproducir-texto]');
  const ultimo = PASOS.length - 1;
  let actual = 0;
  let reloj = null;
  let visible = true;

  const ponerF = (f) => raiz.style.setProperty('--f', f.toFixed(4));
  dibujo.dataset.animacion = PASOS[0].animacion;

  // Marca el paso y cambia el texto (sin mover la línea)
  function mostrar(i, { anunciar = true } = {}) {
    paradas.forEach((parada, n) => {
      if (n === i) parada.setAttribute('aria-current', 'step');
      else parada.removeAttribute('aria-current');
      parada.toggleAttribute('data-pasado', n < i);
    });
    if (i === actual) return;
    actual = i;

    const paso = PASOS[i];
    // Mientras se reproduce solo, no se anuncia cada paso a los lectores de pantalla
    texto.setAttribute('aria-live', anunciar ? 'polite' : 'off');
    const poner = () => {
      titulo.textContent = paso.titulo;
      frase.textContent = paso.frase;
      icono.className = paso.icono === 'asterisco' ? 'icono asterisco-icono' : `icono icono--${paso.icono}`;
      dibujo.dataset.animacion = paso.animacion;
    };
    if (reducido()) return poner();

    texto.getAnimations().forEach((a) => a.cancel());
    const salida = texto.animate(
      [
        { opacity: 1, transform: 'none', filter: 'blur(0)' },
        { opacity: 0, transform: 'translateY(-0.4rem)', filter: 'blur(4px)' },
      ],
      { duration: 160, easing: 'ease-in', fill: 'forwards' },
    );
    salida.onfinish = () => {
      poner();
      texto.animate(
        [
          { opacity: 0, transform: 'translateY(0.6rem)', filter: 'blur(6px)' },
          { opacity: 1, transform: 'none', filter: 'blur(0)' },
        ],
        { duration: 800, easing: EXPO },
      );
      salida.cancel();
    };
    dibujo.getAnimations().forEach((a) => a.cancel());
    dibujo.animate([{ transform: 'scale(0.8) rotate(-90deg)' }, { transform: 'none' }], {
      duration: 900,
      easing: EXPO,
    });
  }

  function elegir(i, opciones) {
    const paso = limitar(i, 0, ultimo);
    ponerF(paso / ultimo);
    mostrar(paso, opciones);
  }

  // Tocar un paso
  paradas.forEach((parada, n) => {
    parada.addEventListener('click', () => {
      detener();
      elegir(n);
      // Safari no le da el foco a un botón al hacerle clic: sin esto, las flechas
      // no responden después de tocar un paso
      parada.focus({ preventScroll: true });
    });
    // Con el teclado: flechas, Inicio y Fin pasan de paso
    parada.addEventListener('keydown', (evento) => {
      const destino = { ArrowRight: n + 1, ArrowLeft: n - 1, Home: 0, End: ultimo }[evento.key];
      if (destino === undefined) return;
      evento.preventDefault();
      detener();
      elegir(destino);
      paradas[limitar(destino, 0, ultimo)].focus();
    });
  });

  // Arrastrar el asterisco por la línea: la línea se llena con el dedo y al soltar
  // se acomoda en el paso más cercano. Un toque sin arrastrar pasa al siguiente.
  let arrastre = null;
  viajero.addEventListener('pointerdown', (evento) => {
    if (evento.button !== 0) return;
    evento.preventDefault();
    detener();
    try {
      viajero.setPointerCapture(evento.pointerId);
    } catch {
      // sin captura igual se puede arrastrar mientras el dedo siga encima
    }
    arrastre = { id: evento.pointerId, x0: evento.clientX, caja: pista.getBoundingClientRect(), movido: false, f: 0 };
  });
  viajero.addEventListener('pointermove', (evento) => {
    if (!arrastre || evento.pointerId !== arrastre.id) return;
    if (!arrastre.movido && Math.abs(evento.clientX - arrastre.x0) < 3) return;
    arrastre.movido = true;
    raiz.classList.add('recorrido--arrastrando');
    const { left, width } = arrastre.caja;
    arrastre.f = limitar((evento.clientX - left) / width, 0, 1);
    ponerF(arrastre.f);
    mostrar(Math.round(arrastre.f * ultimo));
  });
  const soltar = (evento) => {
    if (!arrastre || evento.pointerId !== arrastre.id) return;
    const { movido, f } = arrastre;
    arrastre = null;
    raiz.classList.remove('recorrido--arrastrando');
    if (movido) elegir(Math.round(f * ultimo));
    else elegir(actual === ultimo ? 0 : actual + 1);
  };
  viajero.addEventListener('pointerup', soltar);
  viajero.addEventListener('pointercancel', soltar);

  // Reproducir solo: una pasada por los cinco pasos, con pausa
  function ponerBoton(andando) {
    botonIcono.className = `icono icono--${andando ? 'pausa' : 'seguir'}`;
    botonTexto.textContent = andando ? 'Pausar' : 'Ver el recorrido';
  }
  function reproducir() {
    if (reloj || reducido()) return;
    if (actual === ultimo) elegir(0, { anunciar: false });
    reloj = setInterval(() => {
      if (!visible) return;
      elegir(actual + 1, { anunciar: false });
      if (actual === ultimo) detener();
    }, CADA_PASO);
    ponerBoton(true);
  }
  function detener() {
    clearInterval(reloj);
    reloj = null;
    ponerBoton(false);
  }
  if (!reducido()) {
    boton.hidden = false;
    boton.addEventListener('click', () => (reloj ? detener() : reproducir()));
  }

  // Fuera de pantalla no avanza
  new IntersectionObserver(([entrada]) => (visible = entrada.isIntersecting)).observe(raiz);

  return {
    abrir() {
      elegir(0, { anunciar: false });
      if (!reducido()) setTimeout(reproducir, 900);
    },
    cerrar: detener,
  };
}

/* ---------- Comparador: qué automatizamos ---------- */
const TAREAS = {
  reservas: {
    titulo: 'Turnos de hoy',
    filas: ['Confirmar turno 09:00', 'Confirmar turno 10:30', 'Recordatorio a Cliente 12', 'Avisar una cancelación'],
  },
  reportes: {
    titulo: 'Reporte de la semana',
    filas: ['Juntar las ventas', 'Sumar los gastos', 'Armar el gráfico', 'Mandárselo al dueño'],
  },
  mails: {
    titulo: 'Bandeja de entrada',
    filas: ['Consulta de precios', 'Pedido de turno', 'Reclamo por un pedido', 'Factura de proveedor'],
  },
  stock: {
    titulo: 'Stock',
    filas: ['Descontar venta del Producto A', 'Descontar venta del Producto B', 'Revisar los mínimos', 'Pedir reposición'],
  },
};
const RESULTADO = {
  mano: 'A mano: lo hacés vos, una por una.',
  auto: 'Automático: se hacen solas, apenas llega cada una.',
};

function iniciarComparador(raiz) {
  const tareas = [...raiz.querySelectorAll('[data-tarea]')];
  const ventana = raiz.querySelector('[data-comparador-ventana]');
  const tituloVentana = raiz.querySelector('[data-comparador-titulo]');
  const pendientes = raiz.querySelector('[data-comparador-pendientes]');
  const lista = raiz.querySelector('[data-comparador-filas]');
  const filas = [...lista.children];
  const dedo = raiz.querySelector('.comparador__dedo');
  const interruptor = raiz.querySelector('[data-comparador-interruptor]');
  const resultado = raiz.querySelector('[data-comparador-resultado]');

  let auto = false;
  let hechas = 0;
  let abierto = false;
  let visible = false;

  // Un solo hilo de pasos programados: al cambiar de modo o de tarea se corta entero
  let generacion = 0;
  const esperas = new Set();
  const programar = (fn, ms) => {
    const g = generacion;
    const espera = setTimeout(() => {
      esperas.delete(espera);
      if (g === generacion) fn();
    }, ms);
    esperas.add(espera);
  };
  const cortar = () => {
    generacion += 1;
    esperas.forEach(clearTimeout);
    esperas.clear();
  };

  const contar = () => (pendientes.textContent = `Pendientes: ${filas.length - hechas}`);
  function marcar(i, { destello = false } = {}) {
    filas[i].classList.add('comparador__fila--hecha');
    if (destello) {
      filas[i].classList.remove('comparador__fila--destello');
      void filas[i].offsetWidth; // reinicia la animación del destello
      filas[i].classList.add('comparador__fila--destello');
    }
  }
  function limpiar() {
    hechas = 0;
    filas.forEach((fila) => fila.classList.remove('comparador__fila--hecha', 'comparador__fila--destello'));
    contar();
  }

  // El dedo va hasta el círculo de la fila
  function moverDedo(i) {
    const estado = filas[i].querySelector('.comparador__estado');
    const caja = ventana.getBoundingClientRect();
    const circulo = estado.getBoundingClientRect();
    const mitad = dedo.offsetWidth / 2;
    const x = circulo.left - caja.left + circulo.width / 2 - mitad;
    const y = circulo.top - caja.top + circulo.height / 2 - mitad;
    dedo.style.transform = `translate(${x}px, ${y}px)`;
  }
  function tocar() {
    dedo.animate([{ scale: 1 }, { scale: 0.7 }, { scale: 1 }], { duration: 380, easing: 'ease-out' });
  }

  // Quieto (movimiento reducido): el estado final de cada modo
  function quieto() {
    limpiar();
    if (auto) {
      filas.forEach((_, i) => marcar(i));
      hechas = filas.length;
      contar();
    }
  }

  function andar() {
    cortar();
    if (reducido()) return quieto();
    if (!abierto || !visible) return;
    limpiar();

    if (auto) {
      // Llegan y se resuelven solas, en cascada; después se repite
      dedo.classList.remove('comparador__dedo--visible');
      const cascada = () => {
        filas.forEach((_, i) =>
          programar(() => {
            marcar(i, { destello: true });
            hechas = i + 1;
            contar();
          }, 250 + i * 120),
        );
        programar(() => {
          limpiar();
          programar(cascada, 500);
        }, 4200);
      };
      cascada();
      return;
    }

    // A mano: el dedo va a cada una y la marca, de a una
    dedo.classList.add('comparador__dedo--visible');
    moverDedo(0);
    const siguiente = () => {
      if (hechas === filas.length) {
        programar(() => {
          limpiar();
          moverDedo(0);
          programar(siguiente, 900);
        }, 1800);
        return;
      }
      moverDedo(hechas);
      programar(() => {
        tocar();
        marcar(hechas);
        hechas += 1;
        contar();
        programar(siguiente, 750);
      }, 700);
    };
    programar(siguiente, 400);
  }

  interruptor.addEventListener('click', () => {
    auto = !auto;
    interruptor.setAttribute('aria-checked', String(auto));
    raiz.classList.toggle('comparador--auto', auto);
    resultado.textContent = auto ? RESULTADO.auto : RESULTADO.mano;
    andar();
  });

  tareas.forEach((boton) =>
    boton.addEventListener('click', () => {
      const tarea = TAREAS[boton.dataset.tarea];
      if (!tarea || boton.getAttribute('aria-pressed') === 'true') return;
      tareas.forEach((otro) => otro.setAttribute('aria-pressed', String(otro === boton)));
      tituloVentana.textContent = tarea.titulo;
      filas.forEach((fila, i) => (fila.querySelector('.comparador__texto').textContent = tarea.filas[i]));
      if (!reducido()) {
        lista.animate(
          [
            { opacity: 0, transform: 'translateY(0.5rem)', filter: 'blur(4px)' },
            { opacity: 1, transform: 'none', filter: 'blur(0)' },
          ],
          { duration: 700, easing: EXPO },
        );
      }
      andar();
    }),
  );

  // Solo se mueve abierto y en pantalla
  new IntersectionObserver(([entrada]) => {
    const antes = visible;
    visible = entrada.isIntersecting;
    if (visible !== antes) {
      if (visible) andar();
      else cortar();
    }
  }).observe(raiz);

  return {
    abrir() {
      abierto = true;
      andar();
    },
    cerrar() {
      abierto = false;
      cortar();
    },
  };
}
