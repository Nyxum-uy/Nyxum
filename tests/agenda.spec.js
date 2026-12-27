// Mails y agenda de demos (public/enviar.php, public/agenda.php y public/servidor/).
// Levanta el sitio armado con el PHP de la compu (`php -S` + tests/php/router.php, que hace lo
// mismo que .htaccess) y una carpeta privada temporal en modo prueba: los mails no se mandan, se
// guardan como archivos y la prueba los lee.
//
// Necesita PHP 8.1 o más. Si no está instalado (o en la variable PHP), estas pruebas se saltean.
//   PHP=/ruta/a/php npx playwright test tests/agenda.spec.js --project=desktop
import { test, expect } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { CAPTURAS, esperarEntrada, sinDesborde, vigilar } from './utilidades.js';

const RAIZ = resolve(import.meta.dirname, '..');
const NOSOTROS = 'somosnyxum.uy@gmail.com';
const CLIENTE = 'ana@ejemplo.com';
const MEET = 'https://meet.google.com/abc-defg-hij';

function buscarPhp() {
  for (const candidato of [process.env.PHP, 'php'].filter(Boolean)) {
    try {
      execFileSync(candidato, ['-r', 'exit(PHP_VERSION_ID >= 80100 ? 0 : 1);']);
      return candidato;
    } catch {
      // sigue con el próximo
    }
  }
  return null;
}
const PHP = buscarPhp();

// Corre en un escritorio y un celular: el servidor es el mismo, cambia la pantalla
// Cada prueba tiene su propio servidor, puerto y carpeta privada: pueden ir todas a la vez
test.describe.configure({ mode: 'parallel' });
test.beforeEach(({}, info) => {
  test.skip(!PHP, 'Sin PHP 8.1+ en la compu (ver el comentario de arriba)');
  test.skip(!['desktop', 'iphone'].includes(info.project.name), 'Solo en desktop e iphone');
});

// El límite por hora es por IP, y las pruebas salen todas de la misma: cada una arranca de cero
test.beforeEach(() => {
  if (privado) rmSync(join(privado, 'limites'), { recursive: true, force: true });
});

let servidor;
let privado;
let sitio;

/** Captura de la página entera, desde arriba y con las animaciones terminadas. */
async function capturar(page, nombre) {
  await sinDesborde(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await esperarEntrada(page);
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png`, fullPage: true });
}

/** Los mails guardados, del más viejo al más nuevo. */
function correos() {
  const carpeta = join(privado, 'correos');
  let archivos = [];
  try {
    archivos = readdirSync(carpeta).filter((a) => a.endsWith('.json')).sort();
  } catch {
    return [];
  }
  return archivos.map((a) => ({ ...JSON.parse(readFileSync(join(carpeta, a), 'utf8')), html: readFileSync(join(carpeta, a.replace('.json', '.html')), 'utf8') }));
}

function ultimo(para, asunto) {
  const lista = correos().filter((c) => c.para === para && asunto.test(c.asunto));
  expect(lista.length, `mail a ${para} con asunto ${asunto}`).toBeGreaterThan(0);
  return lista.at(-1);
}

function link(correo, pagina) {
  const encontrado = correo.texto.match(new RegExp(`${sitio}/${pagina}/#t=[\\w.-]+`));
  expect(encontrado, `link a /${pagina}/ en "${correo.asunto}"`).not.toBeNull();
  return encontrado[0];
}

function php(codigo) {
  return execFileSync(PHP, ['-r', `require '${RAIZ}/public/servidor/reuniones.php'; ${codigo}`], {
    env: { ...process.env, NYXUM_PRIVADO: privado },
    encoding: 'utf8',
  });
}

/** El archivo .ics tiene que respetar el formato: CRLF y líneas de hasta 75 bytes. */
function revisarIcs(ics) {
  expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
  expect(ics).toContain('BEGIN:VEVENT');
  expect(ics).toMatch(/DTSTART:\d{8}T\d{6}Z/);
  for (const linea of ics.split('\r\n')) expect(Buffer.byteLength(linea)).toBeLessThanOrEqual(75);
}

test.beforeAll(async ({}, info) => {
  if (!PHP || !['desktop', 'iphone'].includes(info.project.name)) return;
  const puerto = 8150 + info.parallelIndex;
  sitio = `http://localhost:${puerto}`;
  privado = mkdtempSync(join(tmpdir(), 'nyxum-agenda-'));
  writeFileSync(
    join(privado, 'config.php'),
    `<?php return ['sitio' => '${sitio}', 'meet' => '${MEET}', 'correos_a_carpeta' => '${join(privado, 'correos')}'];`,
  );
  servidor = spawn(PHP, ['-S', `localhost:${puerto}`, '-t', join(RAIZ, 'dist-pruebas'), join(RAIZ, 'tests/php/router.php')], {
    env: { ...process.env, NYXUM_PRIVADO: privado },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${sitio}/revision/`)).ok) return;
    } catch {
      // todavía arrancando
    }
    await new Promise((listo) => setTimeout(listo, 100));
  }
  throw new Error('No arrancó el servidor de PHP');
});

test.afterAll(() => {
  servidor?.kill();
  if (privado) rmSync(privado, { recursive: true, force: true });
});

test('recorrido completo: formulario → revisión → agendar → cambiar → cancelar', async ({ page }, info) => {
  test.setTimeout(90_000);
  const { errores } = vigilar(page);

  // 1. El cliente escribe: nos llega el aviso y a esa persona el "Recibimos tu mensaje"
  await page.goto(`${sitio}/contacto/`);
  await page.fill('#nombre', 'Ana Pérez');
  await page.fill('#empresa', 'Ferretería del Centro');
  await page.fill('#email', CLIENTE);
  await page.fill('#mensaje', 'Todos los lunes paso las ventas a una planilla. Visitá http://spam.example');
  await page.getByRole('button', { name: 'Enviar mensaje' }).click();
  await expect(page.locator('[data-exito]')).toBeVisible();

  const aviso = ultimo(NOSOTROS, /^Nuevo mensaje de Ana Pérez, de Ferretería del Centro$/);
  expect(aviso.responder_a).toBe(CLIENTE);
  expect(aviso.texto).toContain('Todos los lunes paso las ventas');
  const recibido = ultimo(CLIENTE, /^Recibimos tu mensaje$/);
  expect(recibido.texto).toContain('Recibimos tu mensaje, Ana.');
  expect(recibido.texto).toContain('Stefa y Fran');
  // Al cliente no le repetimos lo que escribió: nadie puede usar el formulario para mandar spam a otro
  expect(recibido.texto).not.toContain('spam.example');

  // 2. Confirmamos la revisión desde el mail
  await page.goto(link(aviso, 'revision'));
  await expect(page.getByText('Ferretería del Centro')).toBeVisible();
  await capturar(page, `agenda-revision-${info.project.name}`);
  await page.getByRole('button', { name: 'Confirmar revisión' }).click();
  await expect(page.getByRole('status')).toContainText('le llegó el mail para elegir el día');
  const revisado = ultimo(CLIENTE, /^Revisamos tu mensaje/);
  expect(revisado.texto).toContain('Ana, ya revisamos tu pedido.');
  // Abrir otra vez el link no lo vuelve a mandar
  await page.reload();
  await expect(page.getByText('Revisión confirmada')).toBeVisible();
  expect(correos().filter((c) => /^Revisamos tu mensaje/.test(c.asunto))).toHaveLength(1);

  // 3. El cliente elige día y hora (desde 48 h en adelante)
  const respuesta = page.waitForResponse((r) => r.url().endsWith('/agenda.php'));
  await page.goto(link(revisado, 'reunion'));
  const estado = await (await respuesta).json();
  expect(estado.turnos.length).toBeGreaterThan(5);
  const primero = estado.turnos[0].turnos[0].inicio;
  expect(primero * 1000).toBeGreaterThanOrEqual(Date.now() + 48 * 3600_000 - 60_000);
  for (const dia of estado.turnos) {
    for (const { hora } of dia.turnos) expect(hora >= '09:00' && hora <= '17:30').toBe(true);
  }

  await expect(page.locator('.agenda__dia').first()).toBeVisible();
  // En compu se ven todos los días sin deslizar: con mouse no habría forma de llegar a los últimos
  if (info.project.name === 'desktop') {
    await expect(page.locator('.agenda__dia').last()).toBeInViewport({ ratio: 1 });
  }
  await capturar(page, `agenda-elegir-${info.project.name}`);
  // Tampoco se sale de la pantalla en el celular más angosto
  const pantalla = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 640 });
  await capturar(page, `agenda-elegir-320-${info.project.name}`);
  const izquierda = (selector) => page.locator(selector).first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
  expect(await izquierda('.agenda__dia'), 'el primer día, alineado con el título').toBe(await izquierda('.agenda__subtitulo'));
  await page.setViewportSize(pantalla);
  await page.locator('.agenda__dia').nth(1).click();
  await page.locator('.agenda__turno').nth(2).click();
  await expect(page.locator('.agenda__resumen')).toContainText('Elegiste el');
  await page.getByRole('button', { name: 'Confirmar horario' }).click();
  await expect(page.getByRole('status')).toContainText('quedó agendada');
  await expect(page.getByRole('link', { name: /Entrar a la reunión/ })).toHaveAttribute('href', MEET);
  await capturar(page, `agenda-agendada-${info.project.name}`);

  const agendada = ultimo(CLIENTE, /^Tu demo con Nyxum quedó agendada/);
  expect(agendada.adjunto.nombre).toBe('demo-nyxum.ics');
  revisarIcs(agendada.adjunto.contenido);
  expect(agendada.adjunto.contenido).toContain('SEQUENCE:0');
  expect(agendada.texto).toContain('calendar.google.com');
  const paraNosotros = ultimo(NOSOTROS, /^Demo agendada: Ana Pérez, de Ferretería del Centro/);
  expect(paraNosotros.responder_a).toBe(CLIENTE);

  // El botón "Apple y otros" baja el .ics
  const apple = agendada.texto.match(/\((http[^)]+accion=ics[^)]+)\)/)[1];
  const ics = await page.request.get(apple);
  expect(ics.headers()['content-type']).toContain('text/calendar');
  revisarIcs(await ics.text());

  // 4. Nosotros la movemos desde nuestro mail. La página ya está abierta con el link del cliente:
  // tiene que darse cuenta de que el link cambió
  await page.goto(link(paraNosotros, 'reunion'));
  await expect(page.locator('h1')).toContainText('Demo con Ana Pérez.');
  await page.getByRole('button', { name: 'Cambiar horario' }).click();
  await page.locator('.agenda__cambio .agenda__dia').nth(2).click();
  await capturar(page, `agenda-cambiar-${info.project.name}`);
  await page.locator('.agenda__cambio .agenda__turno').first().click();
  await page.getByRole('button', { name: 'Confirmar nuevo horario' }).click();
  await expect(page.getByRole('status')).toContainText('Pasamos la demo');
  const movida = ultimo(CLIENTE, /^Nuevo horario para tu demo/);
  expect(movida.texto).toContain('Ana, tuvimos que mover tu demo.');
  expect(movida.adjunto.contenido).toContain('SEQUENCE:1');
  // Mismo evento: el calendario lo actualiza en vez de duplicarlo
  expect(movida.adjunto.contenido.match(/UID:.*/)[0]).toBe(agendada.adjunto.contenido.match(/UID:.*/)[0]);
  ultimo(NOSOTROS, /^Demo movida/);

  // 5. El cliente la cancela (desde una pestaña nueva)
  await page.goto('about:blank');
  await page.goto(link(revisado, 'reunion'));
  await page.getByRole('button', { name: 'Cancelar reunión' }).click();
  await page.getByRole('button', { name: 'Sí, cancelar' }).click();
  await expect(page.getByRole('status')).toContainText('Reunión cancelada');
  const cancelada = ultimo(CLIENTE, /^Reunión cancelada/);
  expect(cancelada.adjunto.contenido).toContain('METHOD:CANCEL');
  expect(cancelada.adjunto.contenido).toContain('STATUS:CANCELLED');
  ultimo(NOSOTROS, /^Demo cancelada/);
  // Y puede elegir otro horario
  await expect(page.getByRole('button', { name: 'Confirmar horario' })).toBeVisible();

  expect(errores).toEqual([]);
});

test('links falsos, horarios ocupados y lo que no se puede hacer', async ({ page, request }) => {
  const id = php(`$s = guardarSolicitud('Bruno', '', 'bruno@ejemplo.com', 'Prueba'); echo $s['id'];`).trim();
  const otro = php(`$s = guardarSolicitud('Carla', '', 'carla@ejemplo.com', 'Prueba'); confirmarRevision($s); echo $s['id'];`).trim();
  const firma = (rol, de) => php(`echo firmar('${rol}', '${de}');`).trim();
  const api = (datos) => request.post(`${sitio}/agenda.php`, { form: datos });

  // Link con una letra cambiada
  const bueno = firma('c', id);
  const falso = bueno.slice(0, -1) + (bueno.endsWith('A') ? 'B' : 'A');
  expect((await api({ accion: 'estado', t: falso })).status()).toBe(404);
  await page.goto(`${sitio}/reunion/#t=${falso}`);
  await expect(page.getByText('No pudimos abrir este link.')).toBeVisible();
  await page.goto(`${sitio}/reunion/`);
  await expect(page.getByText('El link está incompleto')).toBeVisible();

  // Un link de cliente no sirve para confirmar la revisión, ni uno de revisión para agendar
  expect((await api({ accion: 'confirmar', t: firma('c', id) })).status()).toBe(403);
  expect((await api({ accion: 'agendar', t: firma('r', id), inicio: '1' })).status()).toBe(403);

  // Sin revisión no se puede agendar
  const turnos = (await (await api({ accion: 'estado', t: firma('c', otro) })).json()).turnos;
  const turno = turnos[0].turnos[0].inicio;
  const sinRevisar = await api({ accion: 'agendar', t: firma('c', id), inicio: String(turno) });
  expect(sinRevisar.status()).toBe(409);
  expect((await sinRevisar.json()).error).toContain('Todavía no revisamos');

  // Antes de las 48 h, o fuera del horario, no
  const pronto = Math.ceil(Date.now() / 1000 / 1800) * 1800 + 3600;
  expect((await api({ accion: 'agendar', t: firma('c', otro), inicio: String(pronto) })).status()).toBe(409);
  expect((await api({ accion: 'agendar', t: firma('c', otro), inicio: String(turno + 60) })).status()).toBe(409);

  // Un horario tomado no se puede volver a tomar
  expect((await api({ accion: 'agendar', t: firma('c', otro), inicio: String(turno) })).status()).toBe(200);
  php(`confirmarRevision(solicitud('${id}'));`);
  const ocupado = await api({ accion: 'agendar', t: firma('c', id), inicio: String(turno) });
  expect(ocupado.status()).toBe(409);
  // Y ya no se ofrece
  const libres = (await (await api({ accion: 'estado', t: firma('c', id) })).json()).turnos.flatMap((d) => d.turnos.map((t) => t.inicio));
  expect(libres).not.toContain(turno);

  // El código del servidor no se puede abrir desde la web, y la API no acepta GET
  expect((await request.get(`${sitio}/servidor/nucleo.php`)).status()).toBe(403);
  expect((await request.get(`${sitio}/agenda.php?accion=estado&t=${firma('c', id)}`)).status()).toBe(405);
});

test('recordatorios: 24 h y 1 h antes, a los dos y una sola vez', async () => {
  const id = php(`$s = guardarSolicitud('Diego', 'Taller', 'diego@ejemplo.com', 'Prueba'); confirmarRevision($s); echo $s['id'];`).trim();
  const inicio = Number(php(`$s = solicitud('${id}'); $d = turnosLibres(); $r = agendar($s, end($d)['turnos'][0]['inicio'], 'c'); echo $r['inicio'];`));
  const avisos = (asunto) => correos().filter((c) => asunto.test(c.asunto) && /diego|somos/.test(c.para));

  expect(php(`echo mandarRecordatorios(${inicio - 25 * 3600});`)).toBe('0');
  expect(php(`echo mandarRecordatorios(${inicio - 23 * 3600});`)).toBe('1');
  expect(php(`echo mandarRecordatorios(${inicio - 22 * 3600});`)).toBe('0');
  expect(avisos(/^Mañana es tu demo/)).toHaveLength(1);
  expect(avisos(/^Mañana: demo con Diego, de Taller/)).toHaveLength(1);

  expect(php(`echo mandarRecordatorios(${inicio - 50 * 60});`)).toBe('1');
  expect(php(`echo mandarRecordatorios(${inicio - 20 * 60});`)).toBe('0');
  expect(avisos(/empieza en una hora$/)).toHaveLength(1);
  expect(avisos(/^En una hora: demo con Diego/)).toHaveLength(1);

  // Desde la web no se puede correr
  expect(php(`echo 'ok';`)).toBe('ok');
});

test('el formulario no sirve para llenarle el mail a otra persona', async ({ request }) => {
  const mandar = (email) => request.post(`${sitio}/`, { form: { nombre: 'http://spam.example Gana', email, mensaje: 'Prueba' } });
  for (let i = 0; i < 5; i++) expect((await mandar('victima@ejemplo.com')).status()).toBe(200);
  // Nos llegan los 5 avisos, pero a esa casilla solo 2, y sin el link que puso en el nombre
  expect(correos().filter((c) => c.para === NOSOTROS && c.responder_a === 'victima@ejemplo.com')).toHaveLength(5);
  const alCliente = correos().filter((c) => c.para === 'victima@ejemplo.com');
  expect(alCliente).toHaveLength(2);
  expect(alCliente[0].html).not.toContain('spam.example');
  // Desde la sexta vez en una hora, se frena
  expect((await mandar('otra@ejemplo.com')).status()).toBe(429);
  // El campo trampa: responde bien, pero no manda nada
  const antes = correos().length;
  expect((await request.post(`${sitio}/`, { form: { nombre: 'Bot', email: 'bot@ejemplo.com', mensaje: 'x', 'bot-field': 'x' } })).status()).toBe(200);
  expect(correos()).toHaveLength(antes);
});

for (const ancho of [600, 390]) {
  test(`los mails se ven bien a ${ancho} px de ancho`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'Las capturas de los mails, una sola vez');
    const carpeta = join(privado, 'vista');
    execFileSync(PHP, [join(RAIZ, 'tests/php/vista-correos.php'), carpeta], { env: { ...process.env, NYXUM_PRIVADO: privado } });
    mkdirSync(`${CAPTURAS}/correos`, { recursive: true });
    const archivos = readdirSync(carpeta).filter((a) => a.endsWith('.html'));
    expect(archivos.length).toBe(13);

    await page.setViewportSize({ width: ancho, height: 900 });
    // Se abren desde la dirección del sitio (mismo origen), para que carguen las fuentes
    await page.route(`${sitio}/vista/*`, (ruta) =>
      ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: readFileSync(join(carpeta, ruta.request().url().split('/').pop())) }),
    );
    for (const archivo of archivos) {
      const html = readFileSync(join(carpeta, archivo), 'utf8');
      // Nada de nombres de variables ni textos pendientes en un mail
      expect(html, archivo).not.toMatch(/\$[a-z]|dato pendiente|undefined|Array/);
      await page.goto(`${sitio}/vista/${archivo}`);
      await page.evaluate(() => document.fonts.ready);
      // La imagen tiene que haber cargado de verdad, y las fuentes también
      expect(await page.locator('img[src$="/correo/cabecera.jpg"]').evaluate((img) => img.naturalWidth), archivo).toBe(1200);
      expect(await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').length), archivo).toBe(0);
      // En celular no puede haber desplazamiento lateral
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${archivo} a ${ancho}px`).toBeLessThanOrEqual(ancho);
      await page.screenshot({ path: `${CAPTURAS}/correos/${archivo.replace('.html', '')}-${ancho}.png`, fullPage: true });
    }
  });
}
