// Fondo vivo del hero (o de la cabecera de cada página) y de la banda de marca: un
// solo shader con dos modos (src/shaders/degradado.frag). Hay un único lienzo, que se
// muda a la sección que esté a la vista, y deja de dibujar cuando no se ve ninguna.
//
// Dibuja en otro hilo (js/shader-worker.js): crear el contexto de WebGL bloquea unos
// 100 a 250 ms en Windows, y así eso no traba el scroll, el cursor ni las animaciones.
// Si el navegador no deja dibujar WebGL desde un worker, dibuja la página misma, con el
// mismo código (js/shader-dibujo.js).
//
// Va con WebGL 2 directo y no con Three.js: para un rectángulo con un shader, Three.js
// sumaba 132 KB (gzip) y ~80 ms de arranque en un celular, y no aportaba nada más.
//
// Siempre se monta encima del degradado estático de CSS y aparece con un fundido.
// Si algo falla (sin WebGL 2, contexto perdido, un dispositivo que no llega a ~30
// cuadros por segundo) se retira y vuelve a verse la versión estática, sin errores.

const TACTIL = window.matchMedia('(pointer: coarse)').matches;

// Resolución del dibujo, en proporción de los píxeles CSS. El degradado del hero es
// difuso: a media resolución se ve igual y cuesta la cuarta parte (el grano va
// aparte, nítido, en CSS). Las líneas de la banda sí necesitan nitidez.
const ESCALA = {
  hero: TACTIL ? 0.4 : 0.5,
  banda: Math.min(window.devicePixelRatio || 1, 1.5),
};
const MODO = { hero: 0, banda: 1 };

// El fondo se mueve lento: en la compu alcanza con 60 cuadros por segundo (en pantallas
// de 120 Hz o más no hace falta dibujar el doble) y en el celular con 30, que ahorra batería
const ENTRE_CUADROS = TACTIL ? 1000 / 30 : 1000 / 60;

const EN_WORKER = 'transferControlToOffscreen' in HTMLCanvasElement.prototype && 'Worker' in window;

export function iniciarShader() {
  // En el inicio, el hero; en las otras páginas, su cabecera (cada una con su color al
  // frente: data-variante en el HTML)
  const fondoHero = document.querySelector('.hero__fondo, .cabecera__fondo');
  const banda = document.querySelector('.banda');
  const variante = Number(fondoHero?.dataset.variante ?? 0);
  if (!fondoHero) return;

  const contenedores = { hero: fondoHero, banda };
  let lugar = null; // 'hero', 'banda' o null (no se ve ninguno)
  let canvas = null;
  let motor = null; // quien dibuja: el worker o la página
  let retirado = false;

  // ---------- Lo que avisa quien dibuja ----------
  function alAvisar(tipo) {
    if (retirado) return;
    if (tipo === 'listo') {
      marcar('activo');
      // El fundido de entrada arranca en el cuadro siguiente al primer dibujo
      const lienzo = canvas;
      requestAnimationFrame(() => lienzo.classList.add('shader--listo'));
    } else if (tipo === 'sin-worker') {
      enLaPagina();
    } else {
      // 'sin-webgl', 'lento' o 'perdido'
      retirar();
    }
  }

  // ---------- Dónde dibuja ----------
  function medida(donde) {
    const contenedor = contenedores[donde];
    return [
      Math.max(1, Math.round(contenedor.clientWidth * ESCALA[donde])),
      Math.max(1, Math.round(contenedor.clientHeight * ESCALA[donde])),
    ];
  }

  function ajustar() {
    if (!lugar || !motor) return;
    motor.ajustar(...medida(lugar), MODO[lugar], lugar === 'hero' ? variante : 0);
  }

  function mudar(nuevo) {
    lugar = nuevo;
    if (!motor) return;
    if (!lugar) return motor.detener();
    const contenedor = contenedores[lugar];
    if (canvas.parentNode !== contenedor) {
      // En la banda va detrás del fundido y del logotipo, encima de las ondas de SVG
      const ondas = lugar === 'banda' && contenedor.querySelector('.banda__ondas');
      if (ondas) ondas.after(canvas);
      else contenedor.append(canvas);
    }
    ajustar();
    motor.arrancar();
  }

  function usar(nuevoMotor) {
    motor = nuevoMotor;
    if (lugar) mudar(lugar);
  }

  const visibles = new Set();
  const observador = new IntersectionObserver(
    (entradas) => {
      for (const { target, isIntersecting } of entradas) {
        if (isIntersecting) visibles.add(target);
        else visibles.delete(target);
      }
      const nuevo = visibles.has(fondoHero) ? 'hero' : visibles.has(banda) ? 'banda' : null;
      if (nuevo !== lugar) mudar(nuevo);
    },
    { rootMargin: '10% 0px' },
  );
  const medidas = new ResizeObserver(ajustar);
  for (const contenedor of Object.values(contenedores)) {
    if (!contenedor) continue;
    observador.observe(contenedor);
    medidas.observe(contenedor);
  }

  // Con la pestaña en segundo plano no se dibuja
  const alCambiarVisibilidad = () => {
    if (!motor) return;
    if (document.hidden) motor.detener();
    else if (lugar) motor.arrancar();
  };
  document.addEventListener('visibilitychange', alCambiarVisibilidad);

  // ---------- Mouse ----------
  // Se manda una vez por cuadro, no en cada movimiento
  const objetivo = { x: 0, y: 0 };
  let mousePendiente = false;
  const alMover = (evento) => {
    if (evento.pointerType !== 'mouse') return;
    objetivo.x = (evento.clientX / window.innerWidth) * 2 - 1;
    objetivo.y = 1 - (evento.clientY / window.innerHeight) * 2;
    if (mousePendiente) return;
    mousePendiente = true;
    requestAnimationFrame(() => {
      mousePendiente = false;
      motor?.mouse(objetivo.x, objetivo.y);
    });
  };
  window.addEventListener('pointermove', alMover, { passive: true });

  // ---------- Retirada ----------
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  const alCambiarPreferencia = () => reducido.matches && retirar();
  reducido.addEventListener('change', alCambiarPreferencia);

  function retirar() {
    if (retirado) return;
    retirado = true;
    observador.disconnect();
    medidas.disconnect();
    document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    window.removeEventListener('pointermove', alMover);
    reducido.removeEventListener('change', alCambiarPreferencia);
    marcar('estatico');
    if (!canvas?.isConnected) return motor?.destruir();
    // Se apaga con un fundido y vuelve a verse el degradado estático
    motor?.detener();
    canvas.classList.remove('shader--listo');
    setTimeout(() => {
      canvas.remove();
      motor?.destruir();
    }, 1500);
  }

  // ---------- Quién dibuja ----------
  // Si no se puede desde un worker, la página (con un lienzo nuevo: el que se le pasó
  // al worker ya no se puede usar acá)
  function enLaPagina() {
    motor?.destruir();
    motor = null;
    const anterior = canvas;
    canvas = nuevoLienzo();
    import('./shader-dibujo.js')
      .then(({ crearDibujo }) => {
        if (retirado) return;
        const dibujo = crearDibujo(canvas, { avisar: alAvisar, entreCuadros: ENTRE_CUADROS });
        if (!dibujo) {
          anterior?.remove();
          return retirar();
        }
        if (anterior?.isConnected) anterior.replaceWith(canvas);
        usar(dibujo);
      })
      .catch(() => {
        anterior?.remove();
        retirar();
      });
  }

  if (EN_WORKER) {
    canvas = nuevoLienzo();
    // El tamaño de arranque va antes de pasarle el lienzo al worker
    [canvas.width, canvas.height] = medida('hero');
    try {
      usar(motorEnWorker(canvas, alAvisar));
    } catch {
      enLaPagina();
    }
  } else {
    enLaPagina();
  }
}

function nuevoLienzo() {
  const canvas = document.createElement('canvas');
  canvas.className = 'shader';
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}

// El worker recibe el lienzo y las órdenes; devuelve avisos ('listo', 'lento'...)
function motorEnWorker(canvas, alAvisar) {
  const worker = new Worker(new URL('./shader-worker.js', import.meta.url), { type: 'module' });
  const fuera = canvas.transferControlToOffscreen();
  worker.addEventListener('message', ({ data }) => alAvisar(data.tipo));
  worker.addEventListener('error', (evento) => {
    evento.preventDefault();
    alAvisar('sin-worker');
  });
  worker.postMessage({ tipo: 'iniciar', canvas: fuera, entreCuadros: ENTRE_CUADROS }, [fuera]);
  const enviar = (tipo, ...args) => worker.postMessage({ tipo, args });
  return {
    ajustar: (...args) => enviar('ajustar', ...args),
    mouse: (...args) => enviar('mouse', ...args),
    arrancar: () => enviar('arrancar'),
    detener: () => enviar('detener'),
    destruir() {
      enviar('destruir');
      // Por si el worker no llega a cerrarse solo
      setTimeout(() => worker.terminate(), 1000);
    },
  };
}

// Estado en <html data-shader>, para las pruebas y para depurar
function marcar(estado) {
  document.documentElement.dataset.shader = estado;
}
