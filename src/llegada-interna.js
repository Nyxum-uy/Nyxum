// Corre en el <head>, antes de dibujar nada (lo pone vite.config.js en cada página)
(function () {
  var raiz = document.documentElement;
  // Llegaste desde otra página del sitio: la navegación no repite su entrada
  try {
    var desde = document.referrer;
    if (desde && new URL(desde).origin === location.origin) raiz.classList.add('llegada-interna');
  } catch (e) {}
  if (!raiz.classList.contains('llegada-interna')) return;

  // Si el navegador no hizo la transición entre páginas (Chrome la saltea cuando el mouse
  // se mueve justo al cambiar; Firefox no la tiene), el contenido hace la entrada por su
  // cuenta (transiciones.css): así siempre se ve igual
  if ('onpagereveal' in window) {
    addEventListener('pagereveal', function (evento) {
      if (!evento.viewTransition) raiz.classList.add('sin-transicion');
    }, { once: true });
  } else {
    raiz.classList.add('sin-transicion');
  }

  // Al saltearla, Chrome rechaza una promesa interna y deja un error en la consola.
  // No es un error: la página cambia bien
  addEventListener('unhandledrejection', function (evento) {
    var motivo = evento.reason;
    if (motivo && motivo.name === 'InvalidStateError' && /already revealed/i.test(motivo.message)) evento.preventDefault();
  });
})();
