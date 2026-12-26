import { test, expect } from '@playwright/test';
import { vigilar, recorrer, PAGINAS } from './utilidades.js';

// GitHub Pages: el sitio vive en una carpeta (https://nyxum-uy.github.io/Nyxum/), no en la
// raíz. Si algo apunta a "/..." en vez de "/Nyxum/...", ahí da 404: estilos que no cargan,
// links rotos, fuentes que faltan. Estas pruebas corren solo en los proyectos github-pages
// (playwright.config.js), contra el sitio armado como lo arma el workflow.
//
// Ojo: el formulario de contacto lo recibe api/contacto.php, y GitHub Pages no corre PHP. Ahí no
// se puede enviar (muestra el aviso de error); el PHP se prueba en tests/correo-php.spec.js.

const BASE = '/Nyxum/';
// Las rutas de PAGINAS empiezan con "/": acá van relativas a la carpeta del sitio
const relativa = (ruta) => ruta.replace(/^\//, '');

for (const { ruta, nombre, titulo } of PAGINAS) {
  test(`${nombre}: en GitHub Pages carga entera, con estilos, fuentes y links a /Nyxum/`, async ({ page }) => {
    test.setTimeout(60_000);
    const { errores, externos } = vigilar(page);
    const fallidos = [];
    page.on('response', (r) => r.status() >= 400 && fallidos.push(`${r.status()} ${new URL(r.url()).pathname}`));

    const respuesta = await page.goto(relativa(ruta));
    expect(respuesta.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText(titulo);
    await recorrer(page);

    // Los estilos cargaron: el fondo es el negro de la marca, no el blanco del navegador
    const fondo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(fondo, 'los estilos del sitio cargaron').toBe('rgb(11, 11, 12)');

    // Las fuentes propias se usan y cargaron
    const fuentes = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''));
    });
    expect(fuentes.some((f) => /Bricolage/.test(f)), 'Bricolage Grotesque cargó').toBe(true);

    // Todo link o formulario a otra página del sitio lleva la carpeta adelante
    const sinCarpeta = await page.evaluate((base) => {
      const malos = [];
      for (const el of document.querySelectorAll('a[href], form[action]')) {
        const valor = el.getAttribute(el.tagName === 'FORM' ? 'action' : 'href');
        if (!valor || /^(#|mailto:|tel:|https?:)/.test(valor)) continue;
        const url = new URL(valor, location.href);
        if (url.origin === location.origin && !url.pathname.startsWith(base)) malos.push(valor);
      }
      return malos;
    }, BASE);
    expect(sinCarpeta, 'links internos sin /Nyxum/ (en GitHub Pages dan 404)').toEqual([]);

    expect(fallidos, 'archivos que no se encontraron').toEqual([]);
    expect(errores, 'errores en la consola').toEqual([]);
    expect(externos, 'pedidos a otros dominios').toEqual([]);
  });
}

test('en GitHub Pages, todos los links internos de todas las páginas abren (ninguno da 404)', async ({ page, request }) => {
  test.setTimeout(120_000);
  const destinos = new Set();
  for (const { ruta } of PAGINAS) {
    await page.goto(relativa(ruta));
    const links = await page.evaluate(() =>
      [...document.querySelectorAll('a[href]')]
        .map((a) => new URL(a.getAttribute('href'), location.href))
        .filter((url) => url.origin === location.origin)
        .map((url) => url.pathname),
    );
    links.forEach((l) => destinos.add(l));
  }
  const rotos = [];
  for (const destino of destinos) {
    const r = await request.get(destino);
    if (!r.ok()) rotos.push(`${r.status()} ${destino}`);
  }
  expect(destinos.size, 'se encontraron links para revisar').toBeGreaterThan(5);
  expect(rotos).toEqual([]);
});

test('en GitHub Pages, la navegación lleva de una página a otra dentro de /Nyxum/', async ({ page, isMobile }) => {
  const { errores } = vigilar(page);
  await page.goto('');
  if (isMobile) {
    await page.getByRole('button', { name: 'Menú' }).click();
    await expect(page.locator('#nav-links')).toBeVisible();
    await page.waitForTimeout(700); // que termine de abrirse
  }
  await page.locator('#nav-links').getByRole('link', { name: 'Quiénes somos' }).click();
  await expect(page).toHaveURL(new RegExp(`${BASE}nosotros/$`));
  await expect(page.locator('h1')).toHaveText(/Quiénes\s*somos/);
  // Llegó desde el propio sitio: la entrada suave sabe que es interna
  await expect(page.locator('html')).toHaveClass(/llegada-interna/);
  expect(errores).toEqual([]);
});
