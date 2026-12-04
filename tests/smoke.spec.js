import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { vigilar, sinDesborde, recorrer, CAPTURAS } from './utilidades.js';

// Secciones del one-page, en orden, con el nombre de su captura.
const SECCIONES = [
  ['01-hero', '#inicio'],
  ['02-caos', '.caos'],
  ['03-manifiesto', '.manifiesto'],
  ['04-como-trabajamos', '#como-trabajamos'],
  ['05-que-automatizamos', '#que-automatizamos'],
  ['06-para-quien', '[aria-labelledby="para-quien-titulo"]'],
  ['07-seguridad', '[aria-labelledby="seguridad-titulo"]'],
  ['08-banda', '.banda'],
  ['09-contacto', '#contacto'],
  ['10-footer', '.pie'],
];

test('inicio: carga sin errores (ni de CSP), con fuentes propias y sin pedidos externos', async ({ page }, info) => {
  const { errores, externos } = vigilar(page);
  const respuesta = await page.goto('/');
  expect(respuesta.status()).toBe(200);

  await expect(page.locator('h1')).toContainText('Nexus');
  await expect(page.locator('h1')).toContainText('Lo repetitivo, resuelto.');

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

  await page.waitForTimeout(1800); // entrada del hero
  await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-inicio.png` });

  // Recorrer toda la página no tiene que dar errores ni sacar nada de la pantalla
  await recorrer(page);
  await sinDesborde(page);

  expect(errores, 'errores en la consola').toEqual([]);
  expect(externos, 'pedidos a otros dominios (CDNs, fuentes externas)').toEqual([]);
});

test('capturas de cada sección', async ({ page }, info) => {
  await page.goto('/');
  await recorrer(page); // dispara todas las entradas una vez
  for (const [nombre, selector] of SECCIONES) {
    const seccion = page.locator(selector).first();
    await expect(seccion, `falta la sección ${nombre}`).toBeVisible();
    await seccion.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(1300); // que se acomoden el parallax y las mini-interfaces
    await seccion.screenshot({ path: `${CAPTURAS}/${info.project.name}-${nombre}.png` });
  }
});

test('política de privacidad: responde, sin errores y se puede volver al inicio', async ({ page }, info) => {
  const { errores, externos } = vigilar(page);
  const respuesta = await page.goto('/politica-de-privacidad.html');
  expect(respuesta.status()).toBe(200);
  await expect(page.locator('h1')).toHaveText('Política de privacidad');
  await expect(page.getByText('Ley N.º 18.331')).toBeVisible();

  await sinDesborde(page);
  await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-privacidad.png`, fullPage: true });

  await page.getByRole('link', { name: 'Volver al inicio' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(errores, 'errores en la consola').toEqual([]);
  expect(externos, 'pedidos a otros dominios').toEqual([]);
});

test('recursos fijos: favicon y robots.txt', async ({ request }) => {
  expect((await request.get('/favicon.svg')).status()).toBe(200);
  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain('User-agent');
});

test('el asterisco tiene 8 brazos iguales', async ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'alcanza con revisarlo una vez');
  const svg = readFileSync('src/assets/asterisco.svg', 'utf8');
  const brazos = [...svg.matchAll(/<rect class="brazo" data-i="(\d)"[^>]*width="([\d.]+)" height="([\d.]+)"/g)];
  expect(brazos).toHaveLength(8);
  expect(brazos.map((b) => Number(b[1]))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(new Set(brazos.map((b) => `${b[2]}x${b[3]}`)).size, 'todos los brazos miden lo mismo').toBe(1);
});
