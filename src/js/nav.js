// Navegación: menú desplegable en mobile y píldora que se achica al bajar.
// Las animaciones son CSS (nav.css); acá solo se ponen los atributos.

const DESKTOP = '(min-width: 900px)';
const ACHICAR_DESDE = 40; // px de scroll

export function iniciarNav() {
  const nav = document.querySelector('[data-nav]');
  if (!nav) return;

  const boton = nav.querySelector('[data-nav-boton]');
  const panel = nav.querySelector('[data-nav-panel]');

  const estaAbierto = () => boton.getAttribute('aria-expanded') === 'true';

  // El botón se sigue llamando "Menú": aria-expanded ya anuncia si está abierto,
  // y el ícono pasa de dos líneas a una X (ver nav.css).
  const abrir = (abierto) => {
    boton.setAttribute('aria-expanded', String(abierto));
    nav.toggleAttribute('data-abierto', abierto);
  };

  boton.addEventListener('click', () => abrir(!estaAbierto()));

  // Al elegir una página, el menú se cierra
  panel.addEventListener('click', (evento) => {
    if (evento.target.closest('a')) abrir(false);
  });

  // Escape cierra y devuelve el foco al botón
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && estaAbierto()) {
      abrir(false);
      boton.focus();
    }
  });

  // Tocar fuera del menú lo cierra
  document.addEventListener('click', (evento) => {
    if (estaAbierto() && !nav.contains(evento.target)) abrir(false);
  });

  // Si la pantalla pasa a desktop, el menú mobile se cierra
  window.matchMedia(DESKTOP).addEventListener('change', (evento) => {
    if (evento.matches) abrir(false);
  });

  // Al bajar, la píldora se achica un poco
  const compactar = () => nav.toggleAttribute('data-compacta', window.scrollY > ACHICAR_DESDE);
  window.addEventListener('scroll', compactar, { passive: true });
  compactar();

  precargarAlApuntar();
}

/**
 * Cuando el mouse se apoya en un link a otra página del sitio (o el dedo lo empieza
 * a tocar), el navegador ya va pidiendo esa página: al hacer click aparece al instante.
 * Solo el HTML: los estilos y el JavaScript son los mismos para todas y ya están.
 */
function precargarAlApuntar() {
  const pedidas = new Set([window.location.pathname]);
  const ahorro = navigator.connection?.saveData;
  if (ahorro) return;

  const precargar = (evento) => {
    const enlace = evento.target.closest?.('a[href]');
    if (!enlace || enlace.target || enlace.origin !== window.location.origin) return;
    if (pedidas.has(enlace.pathname)) return;
    pedidas.add(enlace.pathname);
    const pista = document.createElement('link');
    pista.rel = 'prefetch';
    pista.href = enlace.pathname;
    document.head.append(pista);
  };

  document.addEventListener('pointerover', precargar, { passive: true });
  document.addEventListener('touchstart', precargar, { passive: true });
  document.addEventListener('focusin', precargar);
}
