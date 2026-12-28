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
    // Los estilos van por acá y no como atributo: la CSP del sitio bloquea los style="" en el HTML
    if (clave.startsWith('--')) {
      nodo.style.setProperty(clave, valor);
      continue;
    }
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

/** Baja suave hasta que algo se vea, si quedó fuera de la pantalla (en el celular, el paso que sigue). */
function acercar(nodo) {
  const { top, bottom } = nodo.getBoundingClientRect();
  if (top >= 0 && Math.min(bottom, top + 260) <= window.innerHeight) return;
  const y = Math.max(0, window.scrollY + top - window.innerHeight * 0.3);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return window.scrollTo(0, y);
  // Si el scroll suave está activo lo lleva él (js/scroll.js); si no, el navegador
  const pedido = new CustomEvent('nyxum:desplazar', { cancelable: true, detail: { y } });
  if (document.dispatchEvent(pedido)) window.scrollTo({ top: y, behavior: 'smooth' });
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

const enlaceMail = (email, texto = email) => el('a', { href: `mailto:${email}` }, texto);

/** Quién es y qué pidió, siempre en el mismo orden (como en los mails). */
function fichaCliente(datos) {
  return ficha([
    ['Cliente', datos.nombre],
    ['Empresa', datos.empresa || 'No la puso'],
    ['Mail', enlaceMail(datos.email)],
    ['Lo que pidió', el('span', { class: 'agenda__mensaje' }, datos.mensaje)],
  ]);
}

const escribirle = (datos) => enlaceBoton('Escribirle', `mailto:${datos.email}?subject=${encodeURIComponent('Tu mensaje a Nyxum')}`, 'agenda__secundario');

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

/** El recorrido del pedido. Cada paso: [título, detalle, 'hecho' | 'ahora' | 'falta']. */
function recorrido(pasos, avanza) {
  return el(
    'ol',
    { class: `recorrido${avanza ? ' recorrido--avanza' : ''}` },
    pasos.map(([titulo, detalle, estado], i) =>
      el(
        'li',
        { class: `recorrido__paso recorrido__paso--${estado}`, '--i': i, 'aria-current': estado === 'ahora' ? 'step' : null },
        el('span', { class: 'recorrido__marca', 'aria-hidden': 'true' }, el('span', { class: 'asterisco-icono' })),
        el('p', { class: 'recorrido__titulo' }, titulo, el('span', { class: 'solo-lectores' }, estado === 'hecho' ? ' (listo)' : '')),
        el('p', { class: 'recorrido__detalle' }, detalle),
      ),
    ),
  );
}

export async function iniciarRevision() {
  const seccion = document.querySelector('[data-agenda="revision"]');
  const contenido = seccion?.querySelector('[data-contenido]');
  if (!contenido) return;
  const token = leerToken();
  recargarConOtroLink(token);
  if (!token.startsWith('r.')) {
    contenido.replaceChildren(problema('El link está incompleto. Abrilo de nuevo desde el botón "Confirmar revisión" del mail.'));
    return;
  }

  const mostrar = (datos, mensaje = null, recien = false) => {
    const { revisada, reunion } = datos;
    const pasos = recorrido(
      [
        ['Mensaje recibido', `Llegó el ${datos.recibido}.`, 'hecho'],
        ['Revisión', revisada ? `Confirmada el ${datos.revisado}.` : 'Falta que la confirmen.', revisada ? 'hecho' : 'ahora'],
        [
          'Elige día y hora',
          reunion ? `Eligió el ${reunion.dia} a las ${reunion.hora}.` : revisada ? 'Ya tiene la agenda en su mail. Cuando elija, les avisamos.' : 'Cuando confirmen, le mandamos la agenda por mail.',
          reunion ? 'hecho' : revisada ? 'ahora' : 'falta',
        ],
        ['Demo', reunion ? `Por Google Meet, de ${reunion.hora} a ${reunion.fin}.` : `Una llamada de ${datos.duracion} minutos por Google Meet.`, reunion ? 'ahora' : 'falta'],
      ],
      recien,
    );

    let accion;
    if (revisada) {
      cambiarBajada(reunion ? 'Ya está confirmada y la demo tiene fecha.' : 'Ya está confirmada. Le mandamos el mail para elegir el día de su demo.');
      accion = el('div', { class: 'agenda__acciones' }, el('p', { class: 'chip chip--ok' }, 'Revisión confirmada'), escribirle(datos));
    } else {
      const confirmar = boton('Confirmar revisión', { grande: true });
      confirmar.addEventListener('click', () =>
        conEspera(confirmar, async () => {
          const { ok, datos: nuevos } = await pedir('confirmar', token);
          if (!ok) return mostrar(datos, aviso(nuevos.error, 'error'));
          if (!nuevos.ya_estaba) festejar(seccion);
          mostrar(
            nuevos,
            aviso(nuevos.ya_estaba ? 'Esta revisión ya estaba confirmada.' : `Listo. A ${nuevos.nombre} le llegó el mail para elegir el día de su demo.`),
            !nuevos.ya_estaba,
          );
        }),
      );
      accion = el('div', { class: 'agenda__acciones' }, confirmar, escribirle(datos));
    }

    contenido.replaceChildren(
      el(
        'div',
        { class: 'agenda__panel' },
        mensaje,
        el(
          'div',
          { class: 'agenda__columnas' },
          el('div', { class: 'agenda__columna' }, el('h2', { class: 'agenda__subtitulo' }, 'El pedido'), fichaCliente(datos)),
          el('div', { class: 'agenda__columna' }, el('h2', { class: 'agenda__subtitulo' }, 'En qué está'), el('div', { class: 'agenda__tarjeta' }, pasos, accion)),
        ),
      ),
    );
    mensaje?.focus();
  };

  const { ok, datos } = await pedir('estado', token);
  if (!ok) return contenido.replaceChildren(problema(datos.error));
  mostrar(datos);
}

/** El asterisco del fondo da un giro y se ilumina un momento cuando algo sale bien. */
function festejar(seccion) {
  const adorno = seccion.querySelector('.agenda__adorno');
  if (!adorno) return;
  adorno.classList.remove('agenda__adorno--festeja');
  void adorno.offsetWidth; // para que la animación arranque de nuevo si ya había corrido
  adorno.classList.add('agenda__adorno--festeja');
}

// ---------- El calendario ----------

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const mayuscula = (texto) => texto[0].toUpperCase() + texto.slice(1);
const conCero = (n) => String(n).padStart(2, '0');

// Dónde guardar la reunión. En cada aparato va primero el calendario que trae
const CALENDARIOS = { google: 'Google Calendar', apple: 'Calendario de Apple', outlook: 'Outlook', otro: 'Otra aplicación' };

function calendariosDeEsteAparato() {
  const aparato = navigator.userAgent;
  if (/iPhone|iPad|Macintosh/.test(aparato)) return ['apple', 'google', 'outlook', 'otro'].map((clave) => [clave, CALENDARIOS[clave]]);
  if (/Android/.test(aparato)) return [['google', CALENDARIOS.google], ['otro', 'Calendario del celular'], ['outlook', CALENDARIOS.outlook]];
  return ['google', 'outlook', 'otro'].map((clave) => [clave, CALENDARIOS[clave]]);
}

const linkCalendario = (datos, clave) => datos.calendario[clave] ?? datos.calendario.ics;

/** Abre el calendario elegido con la reunión cargada. false si el navegador no dejó abrir la pestaña. */
function abrirCalendario(datos, clave) {
  const link = linkCalendario(datos, clave);
  if (link === datos.calendario.ics) {
    window.location.href = link; // el celular muestra la ficha para guardarla; la compu baja el archivo
    return true;
  }
  return Boolean(window.open(link, '_blank'));
}

/** La tira de arriba de una hoja de calendario: las anillas y el mes. */
function cabezaDeHoja(...contenido) {
  return el('div', { class: 'hoja__cabeza' }, el('span', { class: 'hoja__anilla', 'aria-hidden': 'true' }), el('span', { class: 'hoja__anilla', 'aria-hidden': 'true' }), ...contenido);
}

/**
 * Un almanaque de verdad: una hoja por mes, de lunes a domingo, con los días sin lugar apagados.
 * dias: los que tienen turnos ([{ fecha, dia, turnos }]). alElegir(dia) se llama al tocar uno.
 * Devuelve { nodo, elegir(dia) }: elegir marca un día desde afuera y pasa a su mes si hace falta.
 */
function almanaque(dias, hoy, alElegir) {
  const libres = new Map(dias.map((dia) => [dia.fecha, dia]));
  const [primero, ultimo] = [dias[0].fecha, dias.at(-1).fecha].map((fecha) => {
    const [anio, mes] = fecha.split('-').map(Number);
    return anio * 12 + mes - 1;
  });
  let mesVisible = primero;
  let elegido = null;

  const datosDelMes = (cual) => {
    const [anio, mes] = [Math.floor(cual / 12), cual % 12];
    return {
      anio,
      mes,
      vacios: (new Date(Date.UTC(anio, mes, 1)).getUTCDay() + 6) % 7, // la semana empieza el lunes
      cantidad: new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate(),
    };
  };
  // Todas las hojas con las mismas filas: así no salta lo que está abajo al cambiar de mes
  let filas = 0;
  for (let m = primero; m <= ultimo; m++) filas = Math.max(filas, Math.ceil((datosDelMes(m).vacios + datosDelMes(m).cantidad) / 7));

  const titulo = el('p', { class: 'hoja__mes', 'aria-live': 'polite' });
  const anterior = el('button', { type: 'button', class: 'hoja__flecha hoja__flecha--atras', 'aria-label': 'Mes anterior' }, el('span', { class: 'icono icono--flecha', 'aria-hidden': 'true' }));
  const siguiente = el('button', { type: 'button', class: 'hoja__flecha', 'aria-label': 'Mes siguiente' }, el('span', { class: 'icono icono--flecha', 'aria-hidden': 'true' }));
  const cuerpo = el('div', { class: 'hoja__cuerpo' });

  const pagina = () => {
    const { anio, mes, vacios, cantidad } = datosDelMes(mesVisible);
    titulo.replaceChildren(el('strong', {}, mayuscula(MESES[mes])), ` ${anio}`);
    anterior.disabled = mesVisible === primero;
    siguiente.disabled = mesVisible === ultimo;
    const casillas = Array.from({ length: filas * 7 }, (_, i) => {
      const numero = i - vacios + 1;
      if (numero < 1 || numero > cantidad) return el('span', { class: 'hoja__dia', 'aria-hidden': 'true' });
      const fecha = `${anio}-${conCero(mes + 1)}-${conCero(numero)}`;
      const dia = libres.get(fecha);
      const clase = `hoja__dia${fecha === hoy ? ' hoja__dia--hoy' : ''}`;
      if (!dia) return el('span', { class: clase, 'aria-hidden': 'true' }, String(numero));
      return el(
        'button',
        {
          type: 'button',
          class: `${clase} hoja__dia--libre`,
          'data-fecha': fecha,
          'aria-pressed': String(elegido === fecha),
          'aria-label': dia.dia,
          '--i': i,
          onclick: () => marcar(dia),
        },
        String(numero),
      );
    });
    return el(
      'div',
      { class: 'hoja__pagina' },
      el('div', { class: 'hoja__semana', 'aria-hidden': 'true' }, SEMANA.map((letra) => el('span', {}, letra))),
      el('div', { class: 'hoja__dias', role: 'group', 'aria-label': `Días de ${MESES[mes]} de ${anio} con lugar` }, casillas),
    );
  };

  function marcar(dia) {
    elegido = dia.fecha;
    cuerpo.querySelectorAll('.hoja__dia--libre').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fecha === elegido)));
    alElegir(dia);
  }

  /** Pasa de hoja: la que estaba se levanta desde las anillas y deja ver la otra (al volver, cae encima). */
  const pasar = (sentido) => {
    const vieja = cuerpo.firstElementChild;
    mesVisible += sentido;
    const nueva = pagina();
    cuerpo.replaceChildren(nueva);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (sentido > 0) {
      vieja.classList.add('hoja__pagina--sale');
      vieja.inert = true;
      vieja.addEventListener('animationend', (evento) => evento.target === vieja && vieja.remove());
      cuerpo.append(vieja);
    } else {
      nueva.classList.add('hoja__pagina--cae');
      nueva.addEventListener('animationend', (evento) => evento.target === nueva && nueva.classList.remove('hoja__pagina--cae'));
    }
  };
  anterior.addEventListener('click', () => pasar(-1));
  siguiente.addEventListener('click', () => pasar(1));

  cuerpo.append(pagina());
  return {
    nodo: el('div', { class: 'hoja' }, cabezaDeHoja(anterior, titulo, siguiente), cuerpo),
    elegir(dia) {
      const [anio, mes] = dia.fecha.split('-').map(Number);
      if (mesVisible !== anio * 12 + mes - 1) {
        mesVisible = anio * 12 + mes - 1;
        cuerpo.replaceChildren(pagina());
      }
      marcar(dia);
    },
  };
}

/** Los tres pasos para agendar: día, hora y calendario. alElegir(inicio, calendario) se llama al confirmar. */
function selector(datos, { textoBoton, alElegir }) {
  const dias = datos.turnos ?? [];
  if (!dias.length) {
    return el('p', { class: 'agenda__nota' }, 'No quedan horarios libres en los próximos días. Escribinos a ', enlaceMail(MAIL), ' y lo coordinamos.');
  }

  let turnoElegido = null;
  let calendario = '';
  const titulo = (numero, texto, aparte = '') =>
    el('h3', { class: 'agenda__paso' }, el('span', { class: 'agenda__numero', 'aria-hidden': 'true' }, el('span', {}, String(numero)), el('span', { class: 'icono icono--tilde' })), el('span', {}, texto, aparte ? el('span', { class: 'agenda__aparte' }, ` ${aparte}`) : null));

  const horas = el('div', { class: 'agenda__horas' }, el('p', { class: 'agenda__vacio' }, 'Tocá un día del calendario y acá aparecen los horarios libres.'));
  const resumen = el('p', { class: 'agenda__resumen', 'aria-live': 'polite' }, 'Elegí un día y una hora.');
  const resumir = (texto) => resumen.replaceChildren(el('span', { class: 'agenda__resumen-texto' }, texto));
  const ayuda = el('p', { class: 'agenda__nota', 'aria-live': 'polite' }, 'Si elegís uno, al confirmar se abre con todo cargado. También te mandamos los botones por mail.');
  const confirmar = boton(textoBoton, { grande: true, disabled: true });

  const pasoCalendario = el('div', { class: 'agenda__zona agenda__zona--calendario' });
  const pasoHora = el('div', { class: 'agenda__zona' }, titulo(2, 'Elegí la hora', '(de Uruguay)'), horas);
  const pasoDia = el('div', { class: 'agenda__zona' }, titulo(1, 'Elegí el día'));

  // El número de cada paso se cambia por una tilde cuando está hecho, y el que sigue se marca
  const marcarPasos = (dia, hora) => {
    pasoDia.dataset.estado = dia ? 'hecho' : 'ahora';
    pasoHora.dataset.estado = hora ? 'hecho' : dia ? 'ahora' : 'falta';
    pasoCalendario.dataset.estado = calendario ? 'hecho' : hora ? 'ahora' : 'falta';
  };

  const elegirTurno = (dia, turno) => {
    turnoElegido = turno;
    horas.querySelectorAll('.agenda__turno').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === turno.hora)));
    resumir(`Elegiste el ${dia.dia} a las ${turno.hora}.`);
    confirmar.disabled = false;
    confirmar.classList.add('agenda__listo');
    marcarPasos(true, true);
    acercar(pasoCalendario);
  };

  let conHora = null; // la hora que ya viene elegida con el día ("Lo antes posible")
  const elegirDia = (dia) => {
    turnoElegido = null;
    confirmar.disabled = true;
    confirmar.classList.remove('agenda__listo');
    resumir(`${mayuscula(dia.dia)}: elegí una hora.`);
    marcarPasos(true, false);
    let i = 0;
    const grupo = (nombre, turnos) =>
      turnos.length
        ? el(
            'div',
            { class: 'agenda__grupo', role: 'group', 'aria-label': `${nombre}, ${dia.dia}` },
            el('p', { class: 'agenda__grupo-titulo', 'aria-hidden': 'true' }, nombre),
            el(
              'div',
              { class: 'agenda__turnos' },
              turnos.map((turno) =>
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'agenda__turno',
                    'aria-pressed': 'false',
                    '--i': i++,
                    onclick: () => elegirTurno(dia, turno),
                  },
                  turno.hora,
                ),
              ),
            ),
          )
        : null;
    horas.replaceChildren(
      ...[
        el('p', { class: 'agenda__dia-elegido' }, mayuscula(dia.dia)),
        grupo('Mañana', dia.turnos.filter(({ hora }) => hora < '12:00')),
        grupo('Tarde', dia.turnos.filter(({ hora }) => hora >= '12:00')),
      ].filter(Boolean),
    );
    if (conHora) elegirTurno(dia, conHora);
    else acercar(pasoHora);
  };

  // Un atajo al primer turno libre: queda elegido de un toque, y falta solo confirmar
  const hoja = almanaque(dias, datos.hoy, elegirDia);
  const [primerDia] = dias;
  const [primerTurno] = primerDia.turnos;
  pasoDia.append(
    el(
      'button',
      {
        type: 'button',
        class: 'agenda__rapido',
        onclick: () => {
          conHora = primerTurno;
          hoja.elegir(primerDia);
          conHora = null;
        },
      },
      el('span', { class: 'asterisco-icono', 'aria-hidden': 'true' }),
      el('span', {}, 'Lo antes posible: ', el('strong', {}, `${primerDia.dia}, ${primerTurno.hora}`)),
    ),
    hoja.nodo,
  );

  const opciones = calendariosDeEsteAparato().map(([clave, nombre]) =>
    el(
      'button',
      {
        type: 'button',
        class: 'agenda__opcion',
        'aria-pressed': 'false',
        onclick: (evento) => {
          calendario = calendario === clave ? '' : clave; // tocar de nuevo lo saca
          opciones.forEach((o) => o.setAttribute('aria-pressed', String(calendario !== '' && o === evento.currentTarget)));
          ayuda.textContent = calendario
            ? `Al confirmar se abre ${clave === 'otro' ? 'tu calendario' : nombre} con todo cargado: solo te queda guardar.`
            : 'Si elegís uno, al confirmar se abre con todo cargado. También te mandamos los botones por mail.';
          marcarPasos(pasoDia.dataset.estado === 'hecho', Boolean(turnoElegido));
        },
      },
      el('span', { class: 'agenda__opcion-marca', 'aria-hidden': 'true' }, el('span', { class: 'icono icono--calendario' }), el('span', { class: 'icono icono--check' })),
      nombre,
    ),
  );
  pasoCalendario.append(titulo(3, 'Guardala en tu calendario', '(opcional)'), el('div', { class: 'agenda__opciones', role: 'group', 'aria-label': 'Calendario' }, opciones), ayuda);

  marcarPasos(false, false);

  confirmar.addEventListener('click', () => {
    if (turnoElegido) conEspera(confirmar, () => alElegir(turnoElegido.inicio, calendario));
  });

  const regla = datos.rol === 'n'
    ? 'Ustedes pueden cambiarla o cancelarla hasta que empieza.'
    : `Después la podés cambiar o cancelar hasta ${datos.limite_horas} horas antes. Si podés, avisanos con 24.`;

  return el(
    'div',
    { class: 'agenda__selector' },
    pasoDia,
    pasoHora,
    pasoCalendario,
    el('div', { class: 'agenda__confirmar' }, el('div', {}, resumen, el('p', { class: 'agenda__nota' }, regla)), confirmar),
  );
}

// ---------- /reunion/ ----------

/** "Faltan 2 días y 20 h", "Faltan 5 h 12 min", "Falta 1 min". minutos: los que quedan. */
function cuantoFalta(minutos, duracion) {
  if (minutos <= -duracion) return 'Ya terminó';
  if (minutos <= 0) return 'Es ahora';
  const [dias, horas, resto] = [Math.floor(minutos / 1440), Math.floor((minutos % 1440) / 60), minutos % 60];
  if (dias) return `${dias === 1 ? 'Falta 1 día' : `Faltan ${dias} días`}${horas ? ` y ${horas} h` : ''}`;
  if (horas) return `${horas === 1 ? 'Falta' : 'Faltan'} ${horas} h${resto ? ` ${resto} min` : ''}`;
  return `${resto === 1 ? 'Falta' : 'Faltan'} ${resto} min`;
}

const ANTES_DE_ENTRAR = 15; // minutos antes en que se destaca el botón para entrar

/** Mantiene al día lo que falta mientras la página está abierta; sobre la hora, destaca el botón para entrar. */
function cuentaRegresiva(chip, entrar, inicio, duracion) {
  const actualizar = () => {
    const minutos = Math.ceil((inicio * 1000 - Date.now()) / 60_000);
    const texto = cuantoFalta(minutos, duracion);
    if (chip.textContent !== texto) chip.textContent = texto;
    entrar?.classList.toggle('agenda__entrar--ya', minutos <= ANTES_DE_ENTRAR && minutos > -duracion);
  };
  actualizar();
  const reloj = setInterval(() => (chip.isConnected ? actualizar() : clearInterval(reloj)), 10_000);
}

/** La hoja del día de la demo, arrancada del almanaque. */
function hojaDelDia(reunion, chip) {
  const [semana, numero, mes] = reunion.dia.replaceAll(' de ', ' ').split(' ');
  return el(
    'div',
    { class: 'hoja hoja--dia' },
    cabezaDeHoja(el('p', { class: 'hoja__mes' }, el('strong', {}, mayuscula(mes)))),
    el(
      'div',
      { class: 'hoja__cuerpo' },
      el('p', { class: 'hoja__semana-dia' }, mayuscula(semana)),
      el('p', { class: 'hoja__numero' }, numero),
      el('p', { class: 'hoja__hora' }, `${reunion.hora} a ${reunion.fin}`),
      el('p', { class: 'agenda__nota' }, 'Hora de Uruguay'),
      chip,
      el('span', { class: 'hoja__sello', 'aria-hidden': 'true' }, el('span', { class: 'asterisco-icono' })),
    ),
  );
}

export async function iniciarReunion() {
  const seccion = document.querySelector('[data-agenda="reunion"]');
  const contenido = seccion?.querySelector('[data-contenido]');
  if (!contenido) return;
  const token = leerToken();
  recargarConOtroLink(token);
  if (!token.startsWith('c.') && !token.startsWith('n.')) {
    contenido.replaceChildren(problema('El link está incompleto. Abrilo de nuevo desde el botón del mail.'));
    return;
  }
  const somosNosotros = token.startsWith('n.');

  // guardarEn: el calendario que eligió en el paso 3 ('' si ninguno). Se abre recién cuando quedó confirmada
  const accionar = async (accion, extra, mensajeOk) => {
    const { ok, datos } = await pedir(accion, token, extra);
    if (!ok && !datos.rol) return mostrar(null, aviso(datos.error, 'error'));
    if (ok && accion === 'agendar') festejar(seccion);
    const guardarEn = (ok && extra.calendario) || '';
    mostrar(datos, ok ? aviso(mensajeOk(datos)) : aviso(datos.error, 'error'), guardarEn);
    if (guardarEn) abrirCalendario(datos, guardarEn);
  };

  /** Los botones para guardarla; si ya eligió uno, ese va primero y destacado por si no se abrió. */
  const calendarios = (datos, guardarEn) => {
    const orden = calendariosDeEsteAparato();
    const elegido = orden.find(([clave]) => clave === guardarEn);
    const botones = elegido ? [elegido, ...orden.filter((o) => o !== elegido)] : orden;
    return el(
      'div',
      { class: 'agenda__bloque' },
      el('h3', { class: 'agenda__subtitulo agenda__subtitulo--chico' }, elegido ? `La abrimos en ${guardarEn === 'otro' ? 'tu calendario' : elegido[1]}` : 'Guardala en tu calendario'),
      el('p', { class: 'agenda__nota' }, elegido ? 'Tiene todo cargado: solo te queda guardar. Si no se abrió, tocá el primer botón.' : 'Se abre con el día, la hora y el link ya cargados.'),
      el(
        'div',
        { class: 'agenda__acciones agenda__calendarios' },
        botones.map(([clave, nombre], i) => enlaceBoton(nombre, linkCalendario(datos, clave), elegido && i === 0 ? 'boton--blanco' : 'agenda__calendario')),
      ),
    );
  };

  let ultimo = null;
  const mostrar = (datos, mensaje = null, guardarEn = '') => {
    datos ??= ultimo;
    ultimo = datos;
    if (!datos) return contenido.replaceChildren(problema(mensaje?.textContent ?? ''));
    const partes = [mensaje];
    if (somosNosotros) cambiarTitulo(`Demo con ${datos.nombre}.`);

    if (!datos.revisada) {
      cambiarBajada('Todavía estamos revisando tu pedido.');
      partes.push(el('p', {}, 'Cuando terminemos te llega un mail para elegir el día y la hora de la demo.'));
    } else if (datos.reunion) {
      const r = datos.reunion;
      cambiarBajada(somosNosotros ? `Agendada para el ${r.cuando}.` : 'Tu demo está confirmada. Te esperamos.');
      const zonaCambio = el('div', { class: 'agenda__cambio' });
      const cambiar = boton('Cambiar horario', { clase: 'agenda__secundario' });
      const cancelar = boton('Cancelar reunión', { clase: 'agenda__enlace' });

      cambiar.addEventListener('click', () => {
        zonaCambio.replaceChildren(
          el('h2', { class: 'agenda__subtitulo' }, 'Elegí el nuevo horario'),
          selector(datos, {
            textoBoton: 'Confirmar nuevo horario',
            alElegir: (inicio, calendario) =>
              accionar('agendar', { inicio, calendario }, (d) =>
                somosNosotros
                  ? `Listo. Pasamos la demo al ${d.reunion.cuando} y le avisamos por mail.`
                  : `Listo, la pasamos al ${d.reunion.cuando}. Te mandamos un mail con el nuevo horario.`,
              ),
          }),
        );
        zonaCambio.querySelector('.hoja__dia--libre')?.focus({ preventScroll: true });
        acercar(zonaCambio);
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
        no.addEventListener('click', () => {
          zonaCambio.replaceChildren();
          cancelar.focus();
        });
        zonaCambio.replaceChildren(
          el('div', { class: 'agenda__pregunta', role: 'group', 'aria-label': 'Confirmar cancelación' }, el('p', {}, `¿Cancelar la reunión del ${r.dia} a las ${r.hora}?`), el('div', { class: 'agenda__acciones' }, si, no)),
        );
        si.focus({ preventScroll: true });
        acercar(zonaCambio);
      });

      const gestion = el(
        'div',
        { class: 'agenda__bloque agenda__bloque--suave' },
        el('h3', { class: 'agenda__subtitulo agenda__subtitulo--chico' }, somosNosotros ? 'Si necesitan cambiarla' : '¿Te surgió algo?'),
        el(
          'p',
          { class: 'agenda__nota' },
          ...(somosNosotros
            ? ['Ustedes pueden cambiarla o cancelarla hasta que empieza. Al cliente le avisamos por mail.']
            : datos.puede_cambiar
              ? [`Si podés, avisanos con 24 horas. Desde acá la cambiás o la cancelás hasta el ${r.limite} (${datos.limite_horas} horas antes).`]
              : [`Faltan menos de ${datos.limite_horas} horas y ya no se puede cambiar desde acá. Escribinos a `, enlaceMail(MAIL), ' y lo vemos.']),
        ),
        datos.puede_cambiar || somosNosotros
          ? el('div', { class: 'agenda__acciones' }, datos.puede_cambiar ? [cambiar, cancelar] : null, somosNosotros ? escribirle(datos) : null)
          : null,
      );

      const falta = el('p', { class: 'chip chip--ok' });
      const entrar = datos.meet ? enlaceBoton('Entrar a la reunión', datos.meet, 'boton--coral agenda__entrar') : null;
      cuentaRegresiva(falta, entrar, r.inicio, datos.duracion);

      partes.push(
        el(
          'div',
          { class: 'agenda__columnas agenda__columnas--reunion' },
          el('div', { class: 'agenda__columna' }, hojaDelDia(r, falta), entrar),
          el('div', { class: 'agenda__columna' }, somosNosotros ? fichaCliente(datos) : null, calendarios(datos, guardarEn), gestion),
        ),
        zonaCambio,
      );
    } else {
      cambiarBajada(
        somosNosotros
          ? 'No tiene una reunión agendada. Si querés, proponele un horario.'
          : `Una llamada de ${datos.duracion} minutos por Google Meet. Los horarios arrancan dentro de ${datos.anticipacion_horas} horas, el tiempo que usamos para preparar tu demo.`,
      );
      if (somosNosotros) partes.push(fichaCliente(datos), el('h2', { class: 'agenda__subtitulo' }, 'Proponer un horario'));
      else partes.push(el('h2', { class: 'solo-lectores' }, 'Elegí día y hora'));
      partes.push(
        selector(datos, {
          textoBoton: 'Confirmar horario',
          alElegir: (inicio, calendario) =>
            accionar('agendar', { inicio, calendario }, (d) =>
              somosNosotros
                ? `Listo. Quedó agendada para el ${d.reunion.cuando} y le avisamos por mail.`
                : `¡Listo! Tu demo quedó confirmada para el ${d.reunion.cuando}. Te mandamos un mail con todo.`,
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
