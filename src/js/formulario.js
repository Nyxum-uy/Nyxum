// Formulario de contacto (Netlify Forms): validación en el cliente y envío con fetch.
// Sin JavaScript el formulario igual funciona con la validación nativa del navegador.

const MAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const MENSAJES = {
  nombre: () => 'Escribí tu nombre.',
  email: (valor) =>
    valor ? 'Escribí un mail válido, por ejemplo nombre@empresa.com.' : 'Escribí tu mail.',
  mensaje: () => 'Contanos qué tarea te gustaría dejar de hacer.',
};

/** Devuelve el mensaje de error del campo, o '' si está bien. */
function validar(campo) {
  const valor = campo.value.trim();
  if (campo.name === 'email' && (!valor || !MAIL_VALIDO.test(valor))) return MENSAJES.email(valor);
  if (!valor) return MENSAJES[campo.name]();
  return '';
}

function mostrarError(campo, mensaje) {
  const error = document.getElementById(campo.getAttribute('aria-describedby'));
  campo.setAttribute('aria-invalid', mensaje ? 'true' : 'false');
  error.querySelector('[data-texto]').textContent = mensaje;
  error.hidden = !mensaje;
}

export function iniciarFormulario() {
  const formulario = document.querySelector('[data-formulario]');
  if (!formulario) return;

  const campos = [...formulario.querySelectorAll('[data-validar]')];
  const estado = formulario.querySelector('[data-estado]');
  const exito = document.querySelector('[data-exito]');
  const boton = formulario.querySelector('[type="submit"]');
  const etiquetaBoton = boton.querySelector('[data-boton-texto]');
  const textoBoton = etiquetaBoton.textContent;

  // Mientras se envía, el asterisco del botón gira (contacto.css)
  const enviando = (si) => {
    boton.disabled = si;
    boton.setAttribute('aria-busy', String(si));
    etiquetaBoton.textContent = si ? 'Enviando…' : textoBoton;
  };

  // Con JS mostramos nuestros propios mensajes en lugar de los del navegador
  formulario.noValidate = true;

  // Una vez marcado un error, se corrige en vivo mientras la persona escribe
  const revalidar = (evento) => {
    const campo = evento.target;
    if (campo.getAttribute('aria-invalid') === 'true') mostrarError(campo, validar(campo));
  };
  formulario.addEventListener('input', revalidar);
  formulario.addEventListener('change', revalidar);

  iniciarIdeas(formulario);

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    let primerError = null;
    for (const campo of campos) {
      const mensaje = validar(campo);
      mostrarError(campo, mensaje);
      if (mensaje && !primerError) primerError = campo;
    }
    if (primerError) {
      primerError.focus();
      return;
    }

    estado.hidden = true;
    enviando(true);

    try {
      // A la raíz del sitio (Netlify recibe ahí los formularios); BASE_URL es "/" salvo en GitHub Pages
      const respuesta = await fetch(import.meta.env.BASE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(new FormData(formulario)).toString(),
      });
      if (!respuesta.ok) throw new Error(`Respuesta ${respuesta.status}`);

      formulario.hidden = true;
      exito.hidden = false;
      exito.focus();
    } catch {
      estado.hidden = false;
    } finally {
      enviando(false);
    }
  });
}

/**
 * Los ejemplos de arriba del mensaje: un toque escribe la frase en el campo (después de lo que ya
 * haya) y otro la saca. Lo que escribió la persona no se toca.
 */
function iniciarIdeas(formulario) {
  const ideas = [...formulario.querySelectorAll('[data-idea]')];
  const mensaje = formulario.elements.mensaje;
  const actualizar = () => ideas.forEach((idea) => idea.setAttribute('aria-pressed', String(mensaje.value.includes(idea.dataset.idea))));

  ideas.forEach((idea) =>
    idea.addEventListener('click', () => {
      const frase = idea.dataset.idea;
      const texto = mensaje.value;
      const donde = texto.indexOf(frase);
      const partes = donde < 0 ? [texto, frase] : [texto.slice(0, donde), texto.slice(donde + frase.length)];
      mensaje.value = partes.map((parte) => parte.trim()).filter(Boolean).join(' ');
      // Avisa el cambio como si lo hubiera escrito: así se borra el error, si había
      mensaje.dispatchEvent(new Event('input', { bubbles: true }));
    }),
  );
  mensaje.addEventListener('input', actualizar);
  actualizar(); // el navegador puede haber recordado lo que estaba escrito
}
