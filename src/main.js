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

import { iniciarNav } from './js/nav.js';
import { iniciarFormulario } from './js/formulario.js';

iniciarNav();
iniciarFormulario();
