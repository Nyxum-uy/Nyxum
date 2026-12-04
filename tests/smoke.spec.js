import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

// Las capturas quedan en capturas/ (no se suben al repo) para revisarlas a ojo.
const CAPTURAS = 'capturas';

/** Junta errores de consola/página y pedidos a dominios que no son el nuestro. */
function vigilar(page) {
  const errores = [];
  const externos = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errores.push(msg.text());
  });
  page.on('pageerror', (err) => errores.push(err.message));
  page.on('request', (req) => {
    const url = new URL(req.url());
    const esHttp = url.protocol.startsWith('http');
    if (esHttp && !['localhost', '127.0.0.1'].includes(url.hostname)) externos.push(req.url());
  });
  return { errores, externos };
}

/** Sin scroll horizontal: nada se sale de la pantalla. */
async function sinDesborde(page) {
  const { ancho, contenido } = await page.evaluate(() => ({
    ancho: window.innerWidth,
    contenido: document.documentElement.scrollWidth,
  }));
  expect(contenido, 'hay contenido que se sale de la pantalla').toBeLessThanOrEqual(ancho);
}

test('inicio: carga sin errores, con fuentes propias y sin pedidos externos', async ({ page }, info) => {
  const { errores, externos } = vigilar(page);
  const respuesta = await page.goto('/');
  expect(respuesta.status()).toBe(200);

  await expect(page.locator('h1')).toHaveText('Nexus');
  await expect(page.locator('.logo .asterisco-icono')).toBeVisible();
  await expect(page.getByText('Lo repetitivo, resuelto.')).toBeVisible();

  const fuentes = await page.evaluate(async () => {
    await document.fonts.ready;
    const cargada = (familia, peso) =>
      [...document.fonts].some(
        (f) => f.family.replaceAll('"', '') === familia && f.weight === peso && f.status === 'loaded',
      );
    return {
      'Bricolage 700': cargada('Bricolage Grotesque', '700'),
      'Bricolage 800': cargada('Bricolage Grotesque', '800'),
      'Inter 400': cargada('Inter', '400'),
      'Inter 500': cargada('Inter', '500'),
    };
  });
  expect(fuentes).toEqual({
    'Bricolage 700': true,
    'Bricolage 800': true,
    'Inter 400': true,
    'Inter 500': true,
  });

  await sinDesborde(page);
  await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-inicio.png`, fullPage: true });

  expect(errores, 'errores en la consola').toEqual([]);
  expect(externos, 'pedidos a otros dominios (CDNs, fuentes externas)').toEqual([]);
});

test('política de privacidad: responde y se puede volver al inicio', async ({ page }, info) => {
  const { errores } = vigilar(page);
  const respuesta = await page.goto('/politica-de-privacidad.html');
  expect(respuesta.status()).toBe(200);
  await expect(page.locator('h1')).toHaveText('Política de privacidad');

  await sinDesborde(page);
  await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-privacidad.png`, fullPage: true });

  await page.getByRole('link', { name: 'Volver al inicio' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(errores, 'errores en la consola').toEqual([]);
});

test('el link a la política de privacidad del inicio funciona', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Política de privacidad' }).click();
  await expect(page.locator('h1')).toHaveText('Política de privacidad');
});

test.describe('con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('todo el contenido se ve y se lee', async ({ page }, info) => {
    await page.goto('/');
    for (const selector of ['h1', '.eslogan', '.bajada', '.aviso']) {
      const elemento = page.locator(selector);
      await expect(elemento).toBeVisible();
      await expect(elemento).toHaveCSS('opacity', '1');
    }
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-reducido.png` });
  });
});

test('recursos fijos: favicon disponible', async ({ request }) => {
  const favicon = await request.get('/favicon.svg');
  expect(favicon.status()).toBe(200);
});

test('el asterisco tiene 8 brazos iguales', async ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'alcanza con revisarlo una vez');
  const svg = readFileSync('src/assets/asterisco.svg', 'utf8');
  const brazos = [...svg.matchAll(/<rect class="brazo" data-i="(\d)"[^>]*width="([\d.]+)" height="([\d.]+)"/g)];
  expect(brazos).toHaveLength(8);
  expect(brazos.map((b) => Number(b[1]))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(new Set(brazos.map((b) => `${b[2]}x${b[3]}`)).size, 'todos los brazos miden lo mismo').toBe(1);
});
