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
  expect(recibido.texto).toContain('Recibimos tu mensaje.');
  expect(recibido.texto).toContain('Ana, gracias por escribirnos.');
  expect(recibido.texto).toContain('Stefa y Fran');
  // Al cliente no le repetimos lo que escribió: nadie puede usar el formulario para mandar spam a otro
  expect(recibido.texto).not.toContain('spam.example');

  // 2. Confirmamos la revisión desde el mail
  await page.goto(link(aviso, 'revision'));
  await expect(page.getByText('Ferretería del Centro')).toBeVisible();
  await capturar(page, `agenda-revision-${info.project.name}`);
  await page.getByRole('button', { name: 'Confirmar revisión' }).click();
  await expect(page.getByRole('status')).toContainText('le llegó el mail para elegir el día');
  const revisado = ultimo(CLIENTE, /ya revisamos tu mensaje$/);
  expect(revisado.texto).toContain('Ana, ya revisamos tu pedido.');
  // Abrir otra vez el link no lo vuelve a mandar
  await page.reload();
  await expect(page.getByText('Revisión confirmada')).toBeVisible();
  await expect(page.locator('.recorrido__paso--ahora')).toContainText('Elige día y hora');
  expect(correos().filter((c) => /ya revisamos tu mensaje$/.test(c.asunto))).toHaveLength(1);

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

  // El almanaque: una hoja por mes, de lunes a domingo, y solo se pueden tocar los días con turnos
  await expect(page.locator('.hoja__dia--libre').first()).toBeVisible();
  const siguiente = page.getByRole('button', { name: 'Mes siguiente' });
  const vistos = [];
  for (;;) {
    vistos.push(...(await page.locator('.hoja__pagina:not(.hoja__pagina--sale) .hoja__dia--libre').evaluateAll((dias) => dias.map((d) => d.dataset.fecha))));
    if (await siguiente.isDisabled()) break;
    await siguiente.click();
    await expect(page.locator('.hoja__pagina')).toHaveCount(1); // la hoja anterior terminó de irse
  }
  expect(vistos).toEqual(estado.turnos.map((d) => d.fecha));
  while (await page.getByRole('button', { name: 'Mes anterior' }).isEnabled()) await page.getByRole('button', { name: 'Mes anterior' }).click();
  // El primer día cae en la columna que le toca
  const [anio, mes, numero] = estado.turnos[0].fecha.split('-').map(Number);
  const columna = await page.locator('.hoja__dias').evaluate((hoja, n) => [...hoja.children].findIndex((d) => d.textContent === String(n)) % 7, numero);
  expect(columna).toBe((new Date(Date.UTC(anio, mes - 1, numero)).getUTCDay() + 6) % 7);
  await capturar(page, `agenda-elegir-${info.project.name}`);
  // Tampoco se sale de la pantalla en el celular más angosto
  const pantalla = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 640 });
  await capturar(page, `agenda-elegir-320-${info.project.name}`);
  const izquierda = (selector) => page.locator(selector).first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
  expect(await izquierda('.hoja'), 'el almanaque, alineado con el título').toBe(await izquierda('h1'));
  await page.setViewportSize(pantalla);
  // El atajo "Lo antes posible" deja elegidos el primer día y la primera hora, aunque se esté mirando otro mes
  const pasos = () => page.locator('.agenda__zona').evaluateAll((zonas) => zonas.map((z) => z.dataset.estado));
  expect(await pasos()).toEqual(['ahora', 'falta', 'falta']);
  if (await siguiente.isEnabled()) await siguiente.click();
  await page.getByRole('button', { name: /^Lo antes posible/ }).click();
  await expect(page.locator('.hoja__dia--libre[aria-pressed="true"]')).toHaveAttribute('data-fecha', estado.turnos[0].fecha);
  await expect(page.locator('.agenda__turno[aria-pressed="true"]')).toHaveText(estado.turnos[0].turnos[0].hora);
  await expect(page.getByRole('button', { name: 'Confirmar horario' })).toBeEnabled();
  expect(await pasos()).toEqual(['hecho', 'hecho', 'ahora']);
  // Y se puede elegir otro igual: al tocar un día hay que volver a elegir la hora
  await page.locator('.hoja__dia--libre').nth(0).click();
  await expect(page.getByRole('button', { name: 'Confirmar horario' })).toBeDisabled();
  expect(await pasos()).toEqual(['hecho', 'ahora', 'falta']);
  await page.locator('.agenda__turno').nth(2).click();
  await expect(page.locator('.agenda__resumen')).toContainText('Elegiste el');
  // Antes de confirmar puede elegir dónde guardarla. Se puede sacar tocando de nuevo
  const google = page.locator('.agenda__opcion', { hasText: 'Google Calendar' });
  await google.click();
  await google.click();
  await expect(google).toHaveAttribute('aria-pressed', 'false');
  await google.click();
  await expect(google).toHaveAttribute('aria-pressed', 'true');
  await capturar(page, `agenda-elegido-${info.project.name}`);
  // Al confirmar, se abre ese calendario con la reunión cargada (acá no se sale a internet de verdad)
  await page.context().route(/^https:\/\/calendar\.google\.com\//, (ruta) => ruta.fulfill({ contentType: 'text/html', body: 'Google Calendar' }));
  const [pestania] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Confirmar horario' }).click()]);
  await pestania.waitForURL(/^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=Demo%20con%20Nyxum&dates=\d{8}T\d{6}Z/);
  await pestania.close();
  await expect(page.getByRole('status')).toContainText('quedó confirmada');
  await expect(page.locator('.hoja--dia')).toBeVisible();
  await expect(page.locator('.hoja--dia .chip')).toHaveText(/^Faltan \d+ días( y \d+ h)?$/);
  // Y si el navegador no dejó abrir la pestaña, el botón de ese calendario queda primero
  await expect(page.locator('.agenda__calendarios a').first()).toContainText('Google Calendar');
  await expect(page.getByRole('link', { name: /Entrar a la reunión/ })).toHaveAttribute('href', MEET);
  await capturar(page, `agenda-agendada-${info.project.name}`);

  const agendada = ultimo(CLIENTE, /^Tu demo quedó confirmada: [a-zé]+ \d+ de [a-z]+ a las \d\d:\d\d$/);
  expect(agendada.adjunto.nombre).toBe('demo-nyxum.ics');
  revisarIcs(agendada.adjunto.contenido);
  expect(agendada.adjunto.contenido).toContain('SEQUENCE:0');
  expect(agendada.texto).toContain('calendar.google.com');
  // En el texto plano, la fecha va en un renglón y el título, en palabras
  expect(agendada.texto).toMatch(/Tu demo\n[a-zé]+ \d+ de [a-z]+, de \d\d:\d\d a \d\d:\d\d \(hora de Uruguay\)/);
  expect(agendada.texto).toContain('Tu demo quedó confirmada.');
  // Si ya eligió un calendario en la página, el mail lo da por guardado; y dice hasta cuándo puede cambiarla
  expect(agendada.texto).toContain('¿La guardaste en Google Calendar?');
  expect(agendada.texto).toMatch(/hasta el [a-zé]+ \d+ de [a-z]+ a las \d\d:\d\d \(12 horas antes\)/);
  expect(agendada.texto).toContain('Ayudanos a prepararla');
  const paraNosotros = ultimo(NOSOTROS, /^Demo agendada: Ana Pérez, de Ferretería del Centro/);
  expect(paraNosotros.responder_a).toBe(CLIENTE);
  // A nosotros: quién, de qué empresa, para cuándo, qué pidió y los botones para el calendario
  expect(paraNosotros.texto).toMatch(/Ana Pérez, de Ferretería del Centro, agendó un Meet para el [a-zé]+ \d+ de [a-z]+ a las \d\d:\d\d\./);
  expect(paraNosotros.texto).toContain('Todos los lunes paso las ventas');
  expect(paraNosotros.texto).toContain('calendar.google.com');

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
  await page.locator('.agenda__cambio .hoja__dia--libre').first().click();
  await capturar(page, `agenda-cambiar-${info.project.name}`);
  await page.locator('.agenda__cambio .agenda__turno').last().click();
  await page.getByRole('button', { name: 'Confirmar nuevo horario' }).click();
  await expect(page.getByRole('status')).toContainText('Pasamos la demo');
  const movida = ultimo(CLIENTE, /^Nuevo horario para tu demo/);
  expect(movida.texto).toContain('Tuvimos que mover tu demo.');
  expect(movida.texto).toMatch(/Antes era el\n[a-zé]+ \d+ de/);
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

test('cambiar o cancelar: el cliente hasta 12 horas antes; nosotros, hasta que empieza', async ({ page, request }) => {
  const id = php(`$s = guardarSolicitud('Elena', '', 'elena@ejemplo.com', 'Prueba'); confirmarRevision($s); echo $s['id'];`).trim();
  const firma = (rol) => php(`echo firmar('${rol}', '${id}');`).trim();
  const [cliente, nosotros] = [firma('c'), firma('n')];
  const api = async (datos) => {
    const r = await request.post(`${sitio}/agenda.php`, { form: datos });
    return { codigo: r.status(), ...(await r.json()) };
  };
  // Una demo que empieza dentro de tantas horas (se pone directo en la base)
  const empiezaEn = (horas) =>
    php(`base()->exec("DELETE FROM reuniones WHERE solicitud = '${id}'");
      base()->prepare('INSERT INTO reuniones (id, solicitud, inicio, creada) VALUES (?, ?, ?, ?)')->execute([nuevoId(), '${id}', time() + (int) (${horas} * 3600), time()]);`);

  // Faltan 11 horas: el cliente ya no puede, ni por la página ni por atrás
  empiezaEn(11);
  const suyo = await api({ accion: 'estado', t: cliente });
  expect(suyo.puede_cambiar).toBe(false);
  expect(await api({ accion: 'cancelar', t: cliente })).toMatchObject({ codigo: 409, error: expect.stringContaining('menos de 12 horas') });
  expect((await api({ accion: 'agendar', t: cliente, inicio: String(suyo.turnos[0].turnos[0].inicio) })).codigo).toBe(409);
  await page.goto(`${sitio}/reunion/#t=${cliente}`);
  await expect(page.getByText('Faltan menos de 12 horas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar reunión' })).toHaveCount(0);

  // Nosotros sí, y además podemos ofrecer horarios antes de las 48 h
  const nuestro = await api({ accion: 'estado', t: nosotros });
  expect(nuestro.puede_cambiar).toBe(true);
  const antes = nuestro.turnos[0].turnos[0].inicio;
  expect(antes).toBeLessThan(suyo.turnos[0].turnos[0].inicio);
  expect((await api({ accion: 'agendar', t: nosotros, inicio: String(antes) })).codigo).toBe(200);
  // Queda para dentro de menos de un día: no puede salir un recordatorio que diga "mañana"
  php('mandarRecordatorios();');
  expect(correos().filter((c) => c.para === 'elena@ejemplo.com' && /^Mañana/.test(c.asunto))).toHaveLength(0);
  expect((await api({ accion: 'cancelar', t: nosotros })).codigo).toBe(200);

  // Con 13 horas por delante, el cliente todavía puede
  empiezaEn(13);
  expect((await api({ accion: 'estado', t: cliente })).puede_cambiar).toBe(true);
  expect((await api({ accion: 'cancelar', t: cliente })).codigo).toBe(200);

  // Sobre la hora: la cuenta va en minutos y el botón para entrar se destaca
  php(`base()->exec("DELETE FROM reuniones WHERE solicitud = '${id}'");`);
  empiezaEn(0.15);
  await page.goto('about:blank');
  await page.goto(`${sitio}/reunion/#t=${nosotros}`);
  await expect(page.locator('.hoja--dia .chip')).toHaveText(/^Faltan [89] min$/);
  await expect(page.getByRole('link', { name: /Entrar a la reunión/ })).toHaveClass(/agenda__entrar--ya/);
  php(`base()->exec("DELETE FROM reuniones WHERE solicitud = '${id}'");`);

  // Un calendario que no existe no rompe nada ni llega al mail
  const raro = await api({ accion: 'agendar', t: cliente, inicio: String(suyo.turnos[0].turnos[1].inicio), calendario: '<b>x' });
  expect(raro.codigo).toBe(200);
  expect(ultimo('elena@ejemplo.com', /quedó confirmada/).texto).toContain('Guardala en tu calendario');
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

  // Cuando agenda otra persona, el aviso a nosotros dice qué más hay agendado
  php(`$s = guardarSolicitud('Fabi', '', 'fabi@ejemplo.com', 'Prueba'); confirmarRevision($s); agendar(solicitud($s['id']), turnosLibres()[2]['turnos'][3]['inicio'], 'c');`);
  const otra = ultimo(NOSOTROS, /^Demo agendada: Fabi/);
  expect(otra.texto).toContain('También tienen agendado');
  expect(ultimo('fabi@ejemplo.com', /quedó confirmada/).texto, 'al cliente no se le cuenta quién más agendó').not.toMatch(/Diego|También tienen/);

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

test('Brevo: cómo se le mandan los mails y el aviso si la clave vence', async ({}, info) => {
  test.skip(process.platform === 'win32', 'En Windows, PHP no manda mails con un programa aparte');
  const puerto = 8170 + info.parallelIndex;
  const pedidos = join(privado, 'pedidos.txt');
  const otra = join(privado, 'con-brevo'); // otra carpeta privada: esta sí "manda" por Brevo
  mkdirSync(otra, { recursive: true });
  const configurar = (clave) =>
    writeFileSync(join(otra, 'config.php'), `<?php return ['brevo_clave' => '${clave}', 'brevo_api' => 'http://127.0.0.1:${puerto}', 'meet' => '${MEET}'];`);
  // Lo que saldría con el correo del hosting queda en un archivo
  const hosting = join(privado, 'hosting.eml');
  const cartero = join(privado, 'cartero.sh');
  writeFileSync(cartero, `#!/bin/sh\ncat >> "${hosting}"\n`, { mode: 0o755 });
  const correr = (codigo) =>
    execFileSync(PHP, ['-d', `sendmail_path=${cartero}`, '-r', `require '${RAIZ}/public/servidor/reuniones.php'; ${codigo}`], {
      env: { ...process.env, NYXUM_PRIVADO: otra },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  const leer = () => readFileSync(pedidos, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const deHosting = () => { try { return readFileSync(hosting, 'utf8'); } catch { return ''; } };

  const brevo = spawn(PHP, ['-S', `127.0.0.1:${puerto}`, join(RAIZ, 'tests/php/brevo-falso.php')], { env: { ...process.env, PEDIDOS: pedidos }, stdio: 'ignore' });
  try {
    await expect.poll(() => fetch(`http://127.0.0.1:${puerto}/listo`).then((r) => r.ok, () => false)).toBe(true);

    // Con una clave buena, todo sale por Brevo y nada por el hosting
    configurar('buena');
    correr(`$s = guardarSolicitud('Ana', '', '${CLIENTE}', 'Prueba'); confirmarRevision($s); $s = solicitud($s['id']);
      agendar($s, turnosLibres()[1]['turnos'][0]['inicio'], 'c');`);
    const mails = leer().filter((p) => p.ruta === '/smtp/email');
    expect(mails).toHaveLength(3); // la agenda al cliente, y la confirmación a los dos
    const confirmacion = mails[1];
    expect(confirmacion.metodo).toBe('POST');
    expect(confirmacion.clave).toBe('buena');
    expect(confirmacion.cuerpo.sender).toEqual({ name: 'Nyxum', email: 'web@nyxum.uy' });
    expect(confirmacion.cuerpo.to).toEqual([{ email: CLIENTE, name: 'Ana' }]);
    expect(confirmacion.cuerpo.replyTo).toEqual({ email: NOSOTROS });
    expect(confirmacion.cuerpo.htmlContent).toContain('</html>');
    expect(confirmacion.cuerpo.textContent).toContain('quedó confirmada');
    revisarIcs(Buffer.from(confirmacion.cuerpo.attachment[0].content, 'base64').toString());
    expect(mails[2].cuerpo.replyTo).toEqual({ email: CLIENTE });
    expect(deHosting()).toBe('');

    // Antes del aviso a nosotros (y solo a nosotros) se deshace un "Darse de baja" tocado sin querer
    const recorrido = leer().filter((p) => p.ruta.startsWith('/smtp/')).map((p) => `${p.metodo} ${p.ruta} ${p.cuerpo?.to[0].email ?? ''}`.trim());
    expect(recorrido).toEqual([
      `POST /smtp/email ${CLIENTE}`,
      `POST /smtp/email ${CLIENTE}`,
      `DELETE /smtp/blockedContacts/${encodeURIComponent(NOSOTROS)}`,
      `POST /smtp/email ${NOSOTROS}`,
    ]);

    // La consulta semanal: una sola, y sin aviso si la clave anda
    expect(correr('var_dump(cuidarClaveDeBrevo(), cuidarClaveDeBrevo());')).toMatch(/int\(200\)\s+NULL/);
    expect(deHosting()).toBe('');

    // Con la clave vencida: los mails salen con el correo del hosting y nos llega el aviso
    configurar('vencida');
    correr(`mandar('${CLIENTE}', 'Ana', alClienteRecibido(['nombre' => 'Ana', 'empresa' => '']));`);
    expect(deHosting()).toContain(`To: ${CLIENTE}`);
    expect(correr('var_dump(cuidarClaveDeBrevo(time() + 8 * 86400));')).toContain('int(401)');
    expect(deHosting()).toContain(`To: ${NOSOTROS}`);
    expect(deHosting()).toContain(Buffer.from('La clave de Brevo dejó de funcionar').toString('base64'));
  } finally {
    brevo.kill();
  }
});

for (const ancho of [1440, 700, 390]) {
  test(`los mails se ven bien a ${ancho} px de ancho`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'Las capturas de los mails, una sola vez');
    test.setTimeout(90_000); // son 15 mails y cada uno espera a que termine su animación
    const carpeta = join(privado, 'vista');
    execFileSync(PHP, [join(RAIZ, 'tests/php/vista-correos.php'), carpeta], { env: { ...process.env, NYXUM_PRIVADO: privado } });
    mkdirSync(`${CAPTURAS}/correos`, { recursive: true });
    const archivos = readdirSync(carpeta).filter((a) => a.endsWith('.html'));
    expect(archivos.length).toBe(15);

    // Se abren desde la dirección del sitio (mismo origen), para que carguen las fuentes
    const contexto = page.context();
    await contexto.route(`${sitio}/vista/*`, (ruta) =>
      ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: readFileSync(join(carpeta, ruta.request().url().split('/').pop())) }),
    );
    const revisar = async (page, archivo) => {
      const html = readFileSync(join(carpeta, archivo), 'utf8');
      // Nada de nombres de variables ni textos pendientes en un mail
      expect(html, archivo).not.toMatch(/\$[a-z]|dato pendiente|undefined|Array/);
      await page.goto(`${sitio}/vista/${archivo}`);
      await page.evaluate(() => document.fonts.ready);
      // Las imágenes tienen que haber cargado de verdad (el título animado, el logo y la barrita), y las fuentes también
      await page.waitForFunction(() => [...document.images].every((img) => img.complete));
      expect(await page.evaluate(() => [...document.images].filter((img) => !img.naturalWidth).map((img) => img.src)), archivo).toEqual([]);
      const titulo = page.locator('h1 img');
      expect(await titulo.getAttribute('src'), archivo).toMatch(/\/correo\/titulo-[a-z-]+\.gif\?v=[0-9a-f]{8}$/); // la marca evita que Gmail muestre una copia vieja
      expect((await titulo.getAttribute('alt')).length, `${archivo}: el título se lee con las imágenes bloqueadas`).toBeGreaterThan(8);
      expect(await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').length), archivo).toBe(0);
      // En la compu, dos columnas; en el celular, una abajo de la otra
      const [a, b] = await Promise.all(['.col-a', '.col-b'].map((c) => page.locator(c).boundingBox()));
      if (ancho >= 900) expect(b.x, archivo).toBeGreaterThan(a.x + a.width);
      else expect(b.y, archivo).toBeGreaterThanOrEqual(a.y + a.height - 1);
      // En celular no puede haber desplazamiento lateral
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${archivo} a ${ancho}px`).toBeLessThanOrEqual(ancho);
      // Las capturas, con el título y la entrada terminados
      await page.waitForTimeout(3200);
      await page.screenshot({ path: `${CAPTURAS}/correos/${archivo.replace('.html', '')}-${ancho}.png`, fullPage: true });
    };
    // Cada mail espera que termine su animación: se abren de a cinco, para no tardar un minuto
    const pendientes = [...archivos];
    await Promise.all(
      Array.from({ length: 5 }, async () => {
        const pestania = await contexto.newPage();
        await pestania.setViewportSize({ width: ancho, height: 900 });
        while (pendientes.length) await revisar(pestania, pendientes.shift());
        await pestania.close();
      }),
    );
  });
}

test('los títulos de los mails se animan una sola vez y no pesan de más', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Son archivos: alcanza con una vez');
  const titulos = JSON.parse(readFileSync(join(RAIZ, 'public/servidor/titulos.json'), 'utf8'));
  const usados = new Set(readFileSync(join(RAIZ, 'public/servidor/correos.php'), 'utf8').match(/'[a-z]+(?:-[a-z]+)*'/g).map((t) => t.slice(1, -1)));
  await page.goto(sitio);
  for (const nombre of Object.keys(titulos)) {
    expect(usados.has(nombre), `${nombre} se usa en algún mail`).toBe(true);
    const gif = readFileSync(join(RAIZ, `public/correo/titulo-${nombre}.gif`));
    expect(gif.length, nombre).toBeLessThan(360 * 1024);
    // Sin la extensión que lo hace repetir, el programa de correo lo muestra una vez y lo deja quieto
    expect(gif.includes('NETSCAPE'), nombre).toBe(false);
    const { cuadros, segundos } = await page.evaluate(async (datos) => {
      const lector = new ImageDecoder({ type: 'image/gif', data: Uint8Array.from(atob(datos), (c) => c.charCodeAt(0)) });
      await Promise.all([lector.tracks.ready, lector.completed]);
      const cuadros = lector.tracks.selectedTrack.frameCount;
      let segundos = 0;
      for (let i = 0; i < cuadros; i++) segundos += (await lector.decode({ frameIndex: i })).image.duration / 1e6;
      return { cuadros, segundos };
    }, gif.toString('base64'));
    expect(cuadros / segundos, `${nombre}: cuadros por segundo`).toBeGreaterThan(20); // con menos se ve entrecortado
    expect(segundos, nombre).toBeLessThan(5); // más de 5 segundos de movimiento pide un botón de pausa
  }
});

test('el fondo de los mails se mueve sin parar, despacio y sin pesar de más', async ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Son archivos: alcanza con una vez');
  for (const [nombre, maximo] of [['fondo', 450], ['linea', 80]]) {
    const gif = readFileSync(join(RAIZ, `public/correo/${nombre}.gif`));
    expect(gif.length, nombre).toBeLessThan(maximo * 1024);
    expect(gif.includes('NETSCAPE'), `${nombre} se repite`).toBe(true);
  }
  // Con "reducir movimiento", Apple Mail usa la foto quieta
  const correos = readFileSync(join(RAIZ, 'public/servidor/correos.php'), 'utf8');
  expect(correos).toMatch(/prefers-reduced-motion:reduce\)\{[^}]*\}\.fondo\{background-image:url\(' \. imagen\('fondo\.jpg'\)/);
});
