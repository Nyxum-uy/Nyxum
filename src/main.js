// Punto de entrada del one-page.
import './js/fuentes.js';

import './styles/tokens.css';
import './styles/base.css';
import './styles/componentes.css';
import './styles/iconos.css';

import './styles/secciones/nav.css';
import './styles/secciones/hero.css';
import './styles/secciones/caos.css';
import './styles/secciones/manifiesto.css';
import './styles/secciones/como-trabajamos.css';
import './styles/secciones/que-automatizamos.css';
import './styles/secciones/para-quien.css';
import './styles/secciones/seguridad.css';
import './styles/secciones/banda.css';
import './styles/secciones/contacto.css';
import './styles/secciones/footer.css';
import 'lenis/dist/lenis.css'; // solo aplica cuando Lenis está activo (clase .lenis)

import { iniciarNav } from './js/nav.js';
import { iniciarFormulario } from './js/formulario.js';

iniciarNav();
iniciarFormulario();

// El movimiento (GSAP, ScrollTrigger, SplitText y Lenis) va en un archivo aparte:
// no frena la primera pintura y, con movimiento reducido, ni se descarga.
// La entrada del hero es CSS, así que no depende de esto.
if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  import('./js/movimiento.js').then(({ iniciarMovimiento }) => iniciarMovimiento());
}
