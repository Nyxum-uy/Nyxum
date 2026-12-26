import { test, expect } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as crearServidorTcp } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

// El formulario de contacto de verdad: public/api/contacto.php corriendo en PHP (como en
// Bluehost), con un Brevo de mentira en la compu que anota los mails en vez de mandarlos.
// Necesita PHP instalado (la variable PHP con la ruta, o "php" en el PATH); si no está, se saltea.

const CARPETA_SITIO = resolve(import.meta.dirname, '..', 'dist-pruebas'); // la arma el webServer de playwright.config.js
const CLAVE = 'clave-de-prueba';

/** PHP y lo que le falta cargar (en Windows, sin php.ini, curl viene apagado). */
function buscarPhp() {
  const candidatos = [process.env.PHP, 'php'];
  if (process.platform === 'win32') candidatos.push(join(process.env.LOCALAPPDATA ?? '', 'Microsoft/WinGet/Links/php.exe'));
  for (const php of candidatos.filter(Boolean)) {
    if (spawnSync(php, ['-v']).status !== 0) continue;
    const extensiones = [];
    const tiene = (extension) => spawnSync(php, ['-r', `echo extension_loaded('${extension}') ? 1 : 0;`], { encoding: 'utf8' }).stdout === '1';
    let carpetaExt = null;
    try {
      carpetaExt = join(dirname(realpathSync(php)), 'ext');
    } catch {
      // "php" a secas: está en el PATH, no hace falta la ruta
    }
    for (const extension of ['curl', 'mbstring']) {
      if (!tiene(extension) && carpetaExt && existsSync(join(carpetaExt, `php_${extension}.dll`))) {
        extensiones.push(`-dextension_dir=${carpetaExt}`, `-dextension=${extension}`);
      }
    }
    return { php, extensiones: [...new Set(extensiones)] };
  }
  return null;
}

const puertoLibre = () =>
  new Promise((listo) => {
    const servidor = crearServidorTcp().listen(0, '127.0.0.1', () => {
      const { port } = servidor.address();
      servidor.close(() => listo(port));
    });
  });

const PHP = buscarPhp();
let sitio; // http://127.0.0.1:<puerto> del servidor de PHP
let procesoPhp;
let brevo; // el Brevo de mentira
let carpetaPrivada;
const mails = []; // lo que le llegó a Brevo: { cabeceras, cuerpo }
let respuestasBrevo = []; // códigos que va a contestar, en orden (después, 201)

test.describe('formulario con PHP y Brevo', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!PHP, 'PHP no está instalado (poné su ruta en la variable PHP)');

  test.beforeAll(async ({}, info) => {
    test.skip(info.project.name !== 'desktop', 'es el servidor: una sola vez, con Chrome');
    const puertoBrevo = await puertoLibre();
    brevo = createServer((pedido, respuesta) => {
      let cuerpo = '';
      pedido.on('data', (parte) => (cuerpo += parte));
      pedido.on('end', () => {
        mails.push({ ruta: pedido.url, cabeceras: pedido.headers, cuerpo: JSON.parse(cuerpo) });
        const estado = respuestasBrevo.shift() ?? 201;
        respuesta.writeHead(estado, { 'content-type': 'application/json' });
        respuesta.end(JSON.stringify(estado === 201 ? { messageId: `<${mails.length}@prueba>` } : { code: 'error', message: 'falló' }));
      });
    }).listen(puertoBrevo, '127.0.0.1');

    const puertoPhp = await puertoLibre();
    sitio = `http://127.0.0.1:${puertoPhp}`;
    carpetaPrivada = join(mkdtempSync(join(tmpdir(), 'nyxum-')), 'nyxum-privado');
    mkdirSync(carpetaPrivada);
    writeFileSync(
      join(carpetaPrivada, 'brevo.php'),
      `<?php return [
        'brevo_api_key' => '${CLAVE}',
        'remitente_email' => 'hola@nyxum.uy',
        'sitio' => '${sitio}',
        'brevo_url' => 'http://127.0.0.1:${puertoBrevo}/v3/smtp/email',
        'limite_por_hora' => 3,
      ];`,
    );

    procesoPhp = spawn(PHP.php, [...PHP.extensiones, '-S', `127.0.0.1:${puertoPhp}`, '-t', CARPETA_SITIO], {
      env: { ...process.env, NYXUM_CONFIG: join(carpetaPrivada, 'brevo.php') },
      stdio: 'ignore',
    });
    // Espera a que el servidor de PHP conteste
    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch(`${sitio}/contacto/`)).ok) break;
      } catch {
        // todavía no arrancó
      }
      await new Promise((listo) => setTimeout(listo, 100));
    }
  });

  test.afterAll(async () => {
    procesoPhp?.kill();
    await new Promise((listo) => (brevo ? brevo.close(listo) : listo()));
    if (carpetaPrivada) rmSync(dirname(carpetaPrivada), { recursive: true, force: true });
  });

  test.beforeEach(() => {
    if (!carpetaPrivada) return;
    mails.length = 0;
    respuestasBrevo = [];
    rmSync(join(carpetaPrivada, 'registro'), { recursive: true, force: true }); // los topes, de cero
  });

  const consulta = (datos = {}) => ({
    nombre: 'Ana Pérez',
    empresa: 'Empresa de ejemplo',
    email: 'ana@ejemplo.com',
    mensaje: 'Paso las ventas a una planilla.',
    'bot-field': '',
    ...datos,
  });
  const enviar = (request, datos, cabeceras = {}) =>
    request.post(`${sitio}/api/contacto.php`, { form: consulta(datos), headers: { Accept: 'application/json', ...cabeceras } });

  test('desde la página: le llega el aviso a Nyxum y la confirmación a quien escribió', async ({ page }) => {
    await page.goto(`${sitio}/contacto/`);
    const form = page.locator('form[name="contacto"]');
    await form.getByLabel('Nombre').fill('Ana Pérez');
    await form.getByLabel('Empresa').fill('Panadería "Sol" & <Cía>');
    await form.getByLabel('Mail').fill('ana@ejemplo.com');
    await form.getByLabel('¿Qué tarea te gustaría dejar de hacer?').fill('Todos los lunes paso las ventas.\nMe lleva <toda> la mañana.');
    await form.getByRole('button', { name: 'Enviar mensaje' }).click();
    await expect(page.locator('[data-exito]')).toBeVisible();

    expect(mails).toHaveLength(2);
    const [aviso, confirmacion] = mails.map((mail) => mail.cuerpo);
    for (const mail of mails) {
      expect(mail.ruta).toBe('/v3/smtp/email');
      expect(mail.cabeceras['api-key']).toBe(CLAVE);
    }

    // 1. El aviso: a Nyxum, con todos los datos, y "Responder" le contesta a Ana
    expect(aviso.sender).toEqual({ name: 'Nyxum', email: 'hola@nyxum.uy' });
    expect(aviso.to).toEqual([{ email: 'somosnyxum.uy@gmail.com', name: 'Nyxum' }]);
    expect(aviso.replyTo).toEqual({ email: 'ana@ejemplo.com', name: 'Ana Pérez' });
    expect(aviso.subject).toBe('Nueva consulta: Ana Pérez (Panadería "Sol" & <Cía>)');
    // Lo que escribió la persona va escapado: no puede meter HTML en el mail
    expect(aviso.htmlContent).toContain('Panadería &quot;Sol&quot; &amp; &lt;Cía&gt;');
    expect(aviso.htmlContent).toContain('Todos los lunes paso las ventas.<br>');
    expect(aviso.htmlContent).toContain('Me lleva &lt;toda&gt; la mañana.');
    expect(aviso.htmlContent).not.toContain('<Cía>');
    expect(aviso.htmlContent).toContain('href="mailto:ana@ejemplo.com?subject=Tu%20consulta%20a%20Nyxum"');
    expect(aviso.textContent).toContain('Me lleva <toda> la mañana.');

    // 2. La confirmación: a Ana, con un texto fijo; "Responder" le llega a Nyxum
    expect(confirmacion.to).toEqual([{ email: 'ana@ejemplo.com', name: 'Ana Pérez' }]);
    expect(confirmacion.replyTo).toEqual({ email: 'somosnyxum.uy@gmail.com', name: 'Nyxum' });
    expect(confirmacion.subject).toBe('Recibimos tu consulta');
    expect(confirmacion.htmlContent).toContain('Hola, Ana.');
    expect(confirmacion.htmlContent).toContain('en un par de horas');
    // Nada de lo que escribió (así nadie usa el formulario para mandarle mensajes a otro)
    for (const ajeno of ['Panadería', 'lunes', 'Pérez']) expect(confirmacion.htmlContent).not.toContain(ajeno);

    // Capturas de los dos mails, en la compu y en el celular, para mirarlos
    for (const [nombre, mail] of [['aviso', aviso], ['confirmacion', confirmacion]]) {
      await page.route(`${sitio}/vista-previa/${nombre}`, (route) => route.fulfill({ contentType: 'text/html', body: mail.htmlContent }));
      for (const [ancho, dispositivo] of [[720, 'compu'], [375, 'celular']]) {
        await page.setViewportSize({ width: ancho, height: 900 });
        await page.goto(`${sitio}/vista-previa/${nombre}`);
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('img[alt="Nyxum*"]')).toHaveJSProperty('complete', true);
        await page.screenshot({ path: `capturas/correos/${nombre}-${dispositivo}.png`, fullPage: true });
      }
    }
  });

  test('la trampa para bots: contesta que salió bien, pero no manda nada', async ({ request }) => {
    const respuesta = await enviar(request, { 'bot-field': 'http://spam.example' });
    expect(respuesta.status()).toBe(200);
    expect(await respuesta.json()).toEqual({ ok: true });
    expect(mails).toHaveLength(0);
  });

  test('datos que faltan o no corresponden: no manda nada', async ({ request }) => {
    for (const datos of [{ nombre: '' }, { mensaje: '   ' }, { email: 'ana@' }, { email: '' }, { mensaje: 'x'.repeat(5001) }, { nombre: 'x'.repeat(101) }]) {
      const respuesta = await enviar(request, datos);
      expect(respuesta.status(), JSON.stringify(datos).slice(0, 60)).toBe(422);
      expect(await respuesta.json()).toEqual({ ok: false, error: 'datos' });
    }
    expect(mails).toHaveLength(0);
  });

  test('si Brevo no toma el aviso, la página muestra el error con el mail', async ({ page }) => {
    respuestasBrevo = [500];
    await page.goto(`${sitio}/contacto/`);
    const form = page.locator('form[name="contacto"]');
    await form.getByLabel('Nombre').fill('Ana');
    await form.getByLabel('Mail').fill('ana@ejemplo.com');
    await form.getByLabel('¿Qué tarea te gustaría dejar de hacer?').fill('Planillas.');
    await form.getByRole('button', { name: 'Enviar mensaje' }).click();
    await expect(page.locator('[data-estado]')).toBeVisible();
    await expect(page.locator('[data-exito]')).toBeHidden();
    // No manda la confirmación: la consulta no llegó
    expect(mails).toHaveLength(1);
  });

  test('si falla solo la confirmación, la consulta igual cuenta como enviada', async ({ request }) => {
    respuestasBrevo = [201, 500];
    const respuesta = await enviar(request);
    expect(respuesta.status()).toBe(200);
    expect(await respuesta.json()).toEqual({ ok: true });
    expect(mails).toHaveLength(2);
  });

  test('tope por persona: la cuarta consulta en una hora se frena', async ({ request }) => {
    for (let i = 0; i < 3; i++) expect((await enviar(request)).status()).toBe(200);
    const cuarta = await enviar(request);
    expect(cuarta.status()).toBe(429);
    expect(await cuarta.json()).toEqual({ ok: false, error: 'limite' });
    expect(mails).toHaveLength(6);
  });

  test('otra página no puede usar el formulario, y solo acepta envíos', async ({ request }) => {
    const deOtroSitio = await enviar(request, {}, { Origin: 'https://otro-sitio.example' });
    expect(deOtroSitio.status()).toBe(403);
    const delSitio = await enviar(request, {}, { Origin: sitio });
    expect(delSitio.status()).toBe(200);
    const abrirlo = await request.get(`${sitio}/api/contacto.php`);
    expect(abrirlo.status()).toBe(405);
    expect(mails).toHaveLength(2); // solo el envío desde el sitio
  });

  test('sin JavaScript contesta con una página que se lee', async ({ request }) => {
    const respuesta = await request.post(`${sitio}/api/contacto.php`, { form: consulta() });
    expect(respuesta.status()).toBe(200);
    expect(respuesta.headers()['content-type']).toContain('text/html');
    expect(await respuesta.text()).toContain('Mensaje enviado.');
  });

  test('un "nombre" con un link no aparece en la confirmación', async ({ request }) => {
    expect((await enviar(request, { nombre: 'www.premio.example Ganaste' })).status()).toBe(200);
    const confirmacion = mails[1].cuerpo;
    expect(confirmacion.htmlContent).toContain('Hola.');
    expect(confirmacion.htmlContent).not.toContain('premio');
    expect(confirmacion.textContent).not.toContain('premio');
  });

  test('sin la configuración privada no manda nada y avisa el error', async ({ request }) => {
    const archivo = join(carpetaPrivada, 'brevo.php');
    renameSync(archivo, `${archivo}.guardado`);
    try {
      const respuesta = await enviar(request);
      expect(respuesta.status()).toBe(500);
      expect(await respuesta.json()).toEqual({ ok: false, error: 'configuracion' });
    } finally {
      renameSync(`${archivo}.guardado`, archivo);
    }
    expect(mails).toHaveLength(0);
  });
});
