import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { vigilar, sinDesborde, recorrer, CAPTURAS, PAGINAS } from './utilidades.js';

test('inicio: carga sin errores (ni de CSP), con fuentes propias y sin pedidos externos', async ({ page }, info) => {
  const { errores, externos } = vigilar(page);
  const respuesta = await page.goto('/');
  expect(respuesta.status()).toBe(200);

  // El h1 dice qué hacemos (lo que se busca en Google); el logotipo y el eslogan van arriba
  await expect(page.locator('h1')).toContainText('Automatizamos las tareas repetitivas');
  await expect(page.locator('.hero__titulo')).toContainText('Nyxum');
  await expect(page.locator('.hero__titulo')).toContainText('Lo repetitivo, resuelto.');
  // El logotipo y el eslogan van con la letra de los títulos, aunque no sean el h1
  await expect(page.locator('.wordmark')).toHaveCSS('font-family', /Bricolage Grotesque/);
  await expect(page.locator('.hero__eslogan')).toHaveCSS('font-family', /Bricolage Grotesque/);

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

  expect(errores, 'errores en la consola').toEqual([]);
  expect(externos, 'pedidos a otros dominios (CDNs, fuentes externas)').toEqual([]);
});

// Cada página: responde, su título es el que corresponde, se recorre entera sin errores
// ni pedidos externos, nada se sale de la pantalla, y queda una captura de cada sección.
for (const { ruta, nombre, titulo } of PAGINAS) {
  test(`${nombre}: se recorre entera sin errores ni desbordes`, async ({ page }, info) => {
    test.setTimeout(90_000); // recorre despacio y saca una captura por sección
    const { errores, externos } = vigilar(page);
    const respuesta = await page.goto(ruta);
    expect(respuesta.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(titulo);

    await recorrer(page);
    await sinDesborde(page);

    // Capturas sección por sección (la de página entera no sirve con pins y parallax)
    const secciones = page.locator('main > section, main > header, .pie');
    const cantidad = await secciones.count();
    for (let i = 0; i < cantidad; i++) {
      const seccion = secciones.nth(i);
      await seccion.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-${nombre}-${String(i + 1).padStart(2, '0')}.png` });
    }

    expect(errores, 'errores en la consola').toEqual([]);
    expect(externos, 'pedidos a otros dominios').toEqual([]);
  });
}

test('página no encontrada: ofrece volver al inicio y no se indexa', async ({ page }) => {
  await page.goto('/404.html');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await page.locator('main').getByRole('link', { name: 'Ir al inicio' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('h1')).toContainText('Automatizamos las tareas repetitivas');
});

test('recursos fijos: favicon, robots.txt y mapa del sitio', async ({ request }) => {
  expect((await request.get('/favicon.svg')).status()).toBe(200);

  // Google no acepta SVG para el ícono de sus resultados: tiene que haber un PNG cuadrado de más de 48 px
  const icono = await request.get('/favicon.png');
  expect(icono.headers()['content-type']).toBe('image/png');
  const png = await icono.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)], 'ancho y alto del PNG').toEqual([192, 192]);
  // El .ico de la raíz: 3 imágenes (16, 32 y 48 px)
  const ico = await (await request.get('/favicon.ico')).body();
  expect([ico.readUInt16LE(2), ico.readUInt16LE(4)], 'tipo ícono, 3 medidas').toEqual([1, 3]);

  for (const { ruta } of PAGINAS) {
    expect(await (await request.get(ruta)).text(), ruta).toMatch(/<link rel="icon" href="\/favicon\.png"/);
  }

  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toMatch(/User-agent[\s\S]*Sitemap: .*\/sitemap\.xml/);

  const mapa = await request.get('/sitemap.xml');
  expect(mapa.status()).toBe(200);
  const xml = await mapa.text();
  for (const { ruta } of PAGINAS.filter((p) => !p.sinIndice)) {
    expect(xml).toContain(`${ruta}</loc>`);
  }
  // Cada página con la fecha de su último cambio (AAAA-MM-DD)
  expect(xml.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)).toHaveLength(PAGINAS.filter((p) => !p.sinIndice).length);
  expect(xml, 'la 404 y la agenda no van en el mapa').not.toMatch(/404|revision|reunion/);
});

test('el asterisco tiene 8 brazos iguales', async ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'alcanza con revisarlo una vez');
  const svg = readFileSync('src/assets/asterisco.svg', 'utf8');
  const brazos = [...svg.matchAll(/<rect class="brazo" data-i="(\d)"[^>]*width="([\d.]+)" height="([\d.]+)"/g)];
  expect(brazos).toHaveLength(8);
  expect(brazos.map((b) => Number(b[1]))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(new Set(brazos.map((b) => `${b[2]}x${b[3]}`)).size, 'todos los brazos miden lo mismo').toBe(1);
});
