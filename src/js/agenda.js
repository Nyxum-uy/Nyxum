// La agenda de demos: /revision/ (nosotros confirmamos que revisamos el pedido) y /reunion/
// (el cliente elige día y hora; el cliente y nosotros la podemos cambiar o cancelar).
// Habla con /agenda.php (public/agenda.php), que solo existe en el hosting con PHP (nyxum.uy).
//
// El link firmado llega después del # (no viaja al servidor al abrir la página) y se manda en
// cada pedido. Todo lo que viene del servidor se escribe con textContent, nunca como HTML.

const API = `${import.meta.env.BASE_URL}agenda.php`;
const MAIL = 'somosnyxum.uy@gmail.com';

// ---------- Utilidades ----------

/** Crea un elemento: el('p', { class: 'x' }, 'texto', otroElemento) */
function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === false || valor == null) continue;
    if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
    else nodo.setAttribute(clave, valor === true ? '' : valor);
  }
  nodo.append(...hijos.flat().filter((hijo) => hijo != null && hijo !== false));
  return nodo;
}

function boton(texto, { clase = 'boton--coral', grande = false, ...atributos } = {}) {
  return el(
    'button',
    { type: 'button', class: `boton ${clase}${grande ? ' boton--grande' : ''}`, ...atributos },
    el('span', { class: 'asterisco-icono agenda__giro', 'aria-hidden': 'true' }),
    el('span', { class: 'boton__texto' }, texto),
  );
}

function enlaceBoton(texto, href, clase = 'boton--blanco') {
  const externo = /^https?:/.test(href);
  return el(
    'a',
    { class: `boton ${clase}`, href, ...(externo ? { target: '_blank', rel: 'noopener' } : {}) },
    el('span', { class: 'boton__texto' }, texto),
    externo ? el('span', { class: 'solo-lectores' }, ' (se abre en otra pestaña)') : null,
  );
}

function ficha(filas) {
  return el(
    'dl',
    { class: 'agenda__ficha' },
    filas.filter(Boolean).map(([etiqueta, valor]) =>
      el('div', { class: 'agenda__fila' }, el('dt', {}, etiqueta), el('dd', {}, valor)),
    ),
  );
}

function leerToken() {
  const token = new URLSearchParams(location.hash.slice(1)).get('t') ?? '';
  return /^[rcn]\.[0-9a-f]{16}\.[\w-]{24}$/.test(token) ? token : '';
}

// Si la página ya está abierta y se toca otro link del mail, solo cambia lo que va después
// del #, y el navegador no la vuelve a cargar: hay que hacerlo a mano. (Otros #, como el de
// "Saltar al contenido", no cuentan.)
function recargarConOtroLink(actual) {
  window.addEventListener('hashchange', () => {
    const nuevo = leerToken();
    if (nuevo && nuevo !== actual) location.reload();
  });
}

async function pedir(accion, token, extra = {}) {
  let respuesta;
  try {
    respuesta = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ accion, t: token, ...extra }).toString(),
    });
  } catch {
    return { ok: false, datos: { error: 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.' } };
  }
  const datos = await respuesta.json().catch(() => ({ error: `No pudimos cargar esto. Escribinos a ${MAIL}.` }));
  return { ok: respuesta.ok, codigo: respuesta.status, datos };
}

/** Mientras espera la respuesta, el botón se desactiva y su asterisco gira. */
async function conEspera(elBoton, tarea) {
  elBoton.disabled = true;
  elBoton.setAttribute('aria-busy', 'true');
  try {
    return await tarea();
  } finally {
    elBoton.disabled = false;
    elBoton.removeAttribute('aria-busy');
  }
}

function aviso(texto, tipo = 'ok') {
  return el(
    'div',
    { class: `agenda__aviso agenda__aviso--${tipo}`, role: tipo === 'error' ? 'alert' : 'status', tabindex: '-1' },
    el('span', { class: tipo === 'error' ? 'icono icono--alerta' : 'asterisco-icono', 'aria-hidden': 'true' }),
    el('p', {}, texto),
  );
}

function problema(texto) {
  return el(
    'div',
    { class: 'agenda__panel agenda__problema' },
    el('h2', { class: 'agenda__subtitulo' }, 'No pudimos abrir este link.'),
    el('p', {}, texto),
    el('p', {}, 'Si el problema sigue, escribinos a ', el('a', { href: `mailto:${MAIL}` }, MAIL), '.'),
  );
}

function cambiarTitulo(texto) {
  const titulo = document.querySelector('[data-titulo]');
  if (!titulo) return;
  titulo.replaceChildren(...texto.split(' ').flatMap((palabra, i) => [i ? ' ' : '', el('span', { class: 'cabecera__palabra' }, palabra)]));
}

function cambiarBajada(texto) {
  const bajada = document.querySelector('[data-bajada]');
  if (bajada) bajada.textContent = texto;
}

// ---------- /revision/ ----------

export async function iniciarRevision() {
  const contenido = document.querySelector('[data-agenda="revision"] [data-contenido]');
  if (!contenido) return;
  const token = leerToken();
  recargarConOtroLink(token);
  if (!token.startsWith('r.')) {
    contenido.replaceChildren(problema('El link está incompleto. Abrilo de nuevo desde el botón "Confirmar revisión" del mail.'));
    return;
  }

  const mostrar = (datos, mensaje = null) => {
    const pedido = ficha([
      ['Nombre', datos.nombre],
      ['Empresa', datos.empresa || 'No la puso'],
      ['Mail', el('a', { href: `mailto:${datos.email}` }, datos.email)],
      ['Lo que nos contó', el('span', { class: 'agenda__mensaje' }, datos.mensaje)],
    ]);

    let accion;
    if (datos.revisada) {
      const estado = datos.reunion
        ? `Agendó la demo para el ${datos.reunion.cuando}.`
        : 'Todavía no eligió horario. Cuando lo haga, les llega un mail.';
      accion = el('div', { class: 'agenda__estado' }, el('p', { class: 'chip chip--ok' }, 'Revisión confirmada'), el('p', {}, estado));
    } else {
      const confirmar = boton('Confirmar revisión', { grande: true });
      confirmar.addEventListener('click', () =>
        conEspera(confirmar, async () => {
          const { ok, datos: nuevos } = await pedir('confirmar', token);
          if (!ok) return mostrar(datos, aviso(nuevos.error, 'error'));
          mostrar(
            nuevos,
            aviso(nuevos.ya_estaba ? 'Esta revisión ya estaba confirmada.' : `Listo. A ${nuevos.nombre} le llegó el mail para elegir el día de su demo.`),
          );
        }),
      );
      accion = el('div', { class: 'agenda__acciones' }, confirmar, el('p', { class: 'agenda__nota' }, 'Le llega un mail con el botón para elegir día y hora.'));
    }

    contenido.replaceChildren(el('div', { class: 'agenda__panel' }, mensaje, el('h2', { class: 'agenda__subtitulo' }, 'El pedido'), pedido, accion));
    mensaje?.focus();
  };

  const { ok, datos } = await pedir('estado', token);
  if (!ok) return contenido.replaceChildren(problema(datos.error));
  mostrar(datos);
}

// ---------- /reunion/ ----------

const ABREVIADO = (dia) => {
  // "martes 29 de diciembre" → ["mar", "29", "dic"]
  const [semana, numero, , mes] = dia.split(' ');
  return [semana.slice(0, 3), numero, mes.slice(0, 3)];
};

/** El calendario de turnos. alElegir(inicio) se llama al confirmar. */
function selector(dias, { textoBoton, alElegir }) {
  if (!dias.length) {
    return el(
      'p',
      { class: 'agenda__nota' },
      'No quedan horarios libres en los próximos días. Escribinos a ',
      el('a', { href: `mailto:${MAIL}` }, MAIL),
      ' y lo coordinamos.',
    );
  }

  let diaElegido = 0;
  let turnoElegido = null;
  const listaDias = el('div', { class: 'agenda__dias', role: 'group', 'aria-label': 'Día' });
  const listaTurnos = el('div', { class: 'agenda__turnos', role: 'group', 'aria-label': 'Hora' });
  const resumen = el('p', { class: 'agenda__resumen', 'aria-live': 'polite' }, 'Elegí un día y una hora.');
  const confirmar = boton(textoBoton, { grande: true, disabled: true });

  const pintarTurnos = () => {
    const dia = dias[diaElegido];
    listaTurnos.replaceChildren(
      ...dia.turnos.map((turno) =>
        el(
          'button',
          {
            type: 'button',
            class: 'agenda__turno',
            'aria-pressed': String(turnoElegido?.inicio === turno.inicio),
            onclick: () => {
              turnoElegido = { ...turno, dia: dia.dia };
              pintarTurnos();
              resumen.textContent = `Elegiste el ${dia.dia} a las ${turno.hora} (hora de Uruguay).`;
              confirmar.disabled = false;
            },
          },
          turno.hora,
        ),
      ),
    );
  };

  dias.forEach((dia, i) => {
    const [semana, numero, mes] = ABREVIADO(dia.dia);
    listaDias.append(
      el(
        'button',
        {
          type: 'button',
          class: 'agenda__dia',
          'aria-pressed': String(i === diaElegido),
          'aria-label': dia.dia,
          onclick: (evento) => {
            diaElegido = i;
            listaDias.querySelectorAll('.agenda__dia').forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
            pintarTurnos();
            evento.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' });
          },
        },
        el('span', { class: 'agenda__dia-semana', 'aria-hidden': 'true' }, semana),
        el('span', { class: 'agenda__dia-numero', 'aria-hidden': 'true' }, numero),
        el('span', { class: 'agenda__dia-mes', 'aria-hidden': 'true' }, mes),
      ),
    );
  });
  pintarTurnos();

  confirmar.addEventListener('click', () => {
    if (turnoElegido) conEspera(confirmar, () => alElegir(turnoElegido.inicio));
  });

  return el(
    'div',
    { class: 'agenda__selector' },
    el('p', { class: 'agenda__paso' }, 'Día'),
    listaDias,
    el('p', { class: 'agenda__paso' }, 'Hora (Uruguay)'),
    listaTurnos,
    el('div', { class: 'agenda__confirmar' }, resumen, confirmar),
  );
}

export async function iniciarReunion() {
  const contenido = document.querySelector('[data-agenda="reunion"] [data-contenido]');
  if (!contenido) return;
  const token = leerToken();
  recargarConOtroLink(token);
  if (!token.startsWith('c.') && !token.startsWith('n.')) {
    contenido.replaceChildren(problema('El link está incompleto. Abrilo de nuevo desde el botón del mail.'));
    return;
  }
  const somosNosotros = token.startsWith('n.');

  const accionar = async (accion, extra, mensajeOk) => {
    const { ok, datos } = await pedir(accion, token, extra);
    if (!ok && !datos.rol) return mostrar(null, aviso(datos.error, 'error'));
    mostrar(datos, ok ? aviso(mensajeOk(datos)) : aviso(datos.error, 'error'));
  };

  let ultimo = null;
  const mostrar = (datos, mensaje = null) => {
    datos ??= ultimo;
    ultimo = datos;
    if (!datos) return contenido.replaceChildren(problema(mensaje?.textContent ?? ''));
    const partes = [mensaje];

    if (somosNosotros) {
      cambiarTitulo(`Demo con ${datos.nombre}.`);
      partes.push(
        el('h2', { class: 'agenda__subtitulo' }, 'Quién'),
        ficha([
          ['Nombre', datos.nombre],
          ['Empresa', datos.empresa || 'No la puso'],
          ['Mail', el('a', { href: `mailto:${datos.email}` }, datos.email)],
          ['Lo que nos contó', el('span', { class: 'agenda__mensaje' }, datos.mensaje)],
        ]),
      );
    }

    if (!datos.revisada) {
      cambiarBajada('Todavía estamos revisando tu pedido.');
      partes.push(el('p', {}, 'Cuando terminemos te llega un mail para elegir el día y la hora de la demo.'));
    } else if (datos.reunion) {
      const r = datos.reunion;
      cambiarBajada(somosNosotros ? `Agendada para el ${r.cuando}.` : 'Tu demo está agendada. Te esperamos.');
      const zonaCambio = el('div', { class: 'agenda__cambio' });
      const cambiar = boton('Cambiar horario', { clase: 'boton--blanco' });
      const cancelar = boton('Cancelar reunión', { clase: 'agenda__enlace' });

      cambiar.addEventListener('click', () => {
        zonaCambio.replaceChildren(
          el('h3', { class: 'agenda__subtitulo agenda__subtitulo--chico' }, 'Elegí el nuevo horario'),
          selector(datos.turnos ?? [], {
            textoBoton: 'Confirmar nuevo horario',
            alElegir: (inicio) =>
              accionar('agendar', { inicio }, (d) =>
                somosNosotros
                  ? `Listo. Pasamos la demo al ${d.reunion.cuando} y le avisamos por mail.`
                  : `Listo, la pasamos al ${d.reunion.cuando}. Te mandamos un mail con el nuevo horario.`,
              ),
          }),
        );
        zonaCambio.querySelector('.agenda__dia')?.focus();
      });

      cancelar.addEventListener('click', () => {
        const si = boton('Sí, cancelar', { clase: 'boton--blanco' });
        const no = boton('No, dejarla', { clase: 'agenda__enlace' });
        si.addEventListener('click', () =>
          conEspera(si, () =>
            accionar('cancelar', {}, () =>
              somosNosotros
                ? 'Reunión cancelada. Le avisamos por mail con un botón para elegir otro horario.'
                : 'Reunión cancelada. Te mandamos un mail. Si querés, elegí otro horario abajo.',
            ),
          ),
        );
        no.addEventListener('click', () => zonaCambio.replaceChildren());
        zonaCambio.replaceChildren(
          el('div', { class: 'agenda__pregunta', role: 'group', 'aria-label': 'Confirmar cancelación' }, el('p', {}, `¿Cancelar la reunión del ${r.dia} a las ${r.hora}?`), el('div', { class: 'agenda__acciones' }, si, no)),
        );
        si.focus();
      });

      partes.push(
        el('h2', { class: 'agenda__subtitulo' }, 'La reunión'),
        ficha([['Cuándo', r.cuando], datos.meet && ['Dónde', el('a', { href: datos.meet, target: '_blank', rel: 'noopener' }, 'Google Meet')]]),
        el(
          'div',
          { class: 'agenda__acciones' },
          datos.meet ? enlaceBoton('Entrar a la reunión', datos.meet, 'boton--coral') : null,
        ),
        el('h3', { class: 'agenda__subtitulo agenda__subtitulo--chico' }, 'Agregala a tu calendario'),
        el(
          'div',
          { class: 'agenda__acciones agenda__calendarios' },
          enlaceBoton('Google Calendar', datos.calendario.google, 'agenda__calendario'),
          enlaceBoton('Outlook', datos.calendario.outlook, 'agenda__calendario'),
          enlaceBoton('Apple y otros (.ics)', datos.calendario.ics, 'agenda__calendario'),
        ),
        datos.puede_cambiar
          ? el('div', { class: 'agenda__acciones agenda__gestion' }, cambiar, cancelar)
          : null,
        zonaCambio,
      );
    } else {
      cambiarBajada(
        somosNosotros
          ? 'No tiene una reunión agendada. Si querés, proponele un horario.'
          : `Elegí el día y la hora. Los horarios arrancan dentro de ${datos.anticipacion_horas} horas, el tiempo que usamos para preparar tu demo.`,
      );
      partes.push(
        el('h2', { class: 'agenda__subtitulo' }, somosNosotros ? 'Proponer un horario' : 'Elegí día y hora'),
        selector(datos.turnos ?? [], {
          textoBoton: 'Confirmar horario',
          alElegir: (inicio) =>
            accionar('agendar', { inicio }, (d) =>
              somosNosotros
                ? `Listo. Quedó agendada para el ${d.reunion.cuando} y le avisamos por mail.`
                : `¡Listo! Tu demo quedó agendada para el ${d.reunion.cuando}. Te mandamos un mail con todo.`,
            ),
        }),
      );
    }

    contenido.replaceChildren(el('div', { class: 'agenda__panel' }, ...partes.filter(Boolean)));
    mensaje?.focus();
  };

  const { ok, datos } = await pedir('estado', token);
  if (!ok) return contenido.replaceChildren(problema(datos.error));
  mostrar(datos);
}
