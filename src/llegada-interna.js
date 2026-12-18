// Corre en el <head>, antes de dibujar nada (lo pone vite.config.js en cada página)
(function () {
  var raiz = document.documentElement;

  // Una transición entre páginas que el navegador corta (por ejemplo, si se vuelve a
  // cambiar de página antes de que termine la anterior) rechaza sus promesas, y si nadie
  // las atiende quedan como error en la consola. No es un error: la página cambia bien.
  // Se atienden en las dos puntas: la página que se va (pageswap) y la que llega (pagereveal).
  function atender(transicion, alCortarse) {
    if (!transicion) return;
    transicion.ready.catch(function () {
      if (alCortarse) alCortarse();
    });
    transicion.finished.catch(function () {});
    if (transicion.updateCallbackDone) transicion.updateCallbackDone.catch(function () {});
  }
  addEventListener('pageswap', function (evento) {
    atender(evento.viewTransition);
  });
  // Por las dudas (navegadores que rechazan otra promesa interna): solo las de una transición cortada
  addEventListener('unhandledrejection', function (evento) {
    var motivo = evento.reason;
    if (motivo && motivo.name === 'InvalidStateError' && /transition was aborted|already revealed/i.test(motivo.message)) {
      evento.preventDefault();
    }
  });

  // Llegaste desde otra página del sitio: la navegación no repite su entrada
  try {
    var desde = document.referrer;
    if (desde && new URL(desde).origin === location.origin) raiz.classList.add('llegada-interna');
  } catch (e) {}
  if (!raiz.classList.contains('llegada-interna')) return;

  // Si el navegador no hizo la transición entre páginas (Chrome la saltea cuando el mouse
  // se mueve justo al cambiar, o la corta; Firefox no la tiene), el contenido hace la
  // entrada por su cuenta (transiciones.css): así siempre se ve igual
  var sinTransicion = function () {
    raiz.classList.add('sin-transicion');
  };
  if ('onpagereveal' in window) {
    addEventListener('pagereveal', function (evento) {
      if (evento.viewTransition) atender(evento.viewTransition, sinTransicion);
      else sinTransicion();
    }, { once: true });
  } else {
    sinTransicion();
  }
})();
