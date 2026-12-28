import { test, expect } from '@playwright/test';
import { vigilar, esperarEntrada, recorrer, CAPTURAS } from './utilidades.js';

// Interacciones de js/interacciones.js y los efectos al pasar el mouse de CSS.

/** Centro de un elemento en la pantalla. */
async function centro(locator) {
  const caja = await locator.boundingBox();
  return { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 };
}

/** Giro escrito en la propiedad rotate (0 si no tiene). */
const giro = (locator) => locator.evaluate((el) => parseFloat(el.style.rotate) || 0);

/** Desplazamiento vertical escrito en la propiedad translate (0 si no tiene). */
const alzada = (locator) => locator.evaluate((el) => parseFloat(el.style.translate.split(' ')[1]) || 0);

async function cargar(page, ruta = '/') {
  await page.goto(ruta);
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  await esperarEntrada(page);
}

test.describe('con mouse', () => {
  test.skip(({ isMobile }) => isMobile, 'solo con mouse');

  test('las letras de "Nyxum" se levantan cerca del mouse y el asterisco lo mira', async ({ page }) => {
    const { errores } = vigilar(page);
    await cargar(page);

    const letras = page.locator('.wordmark__letra');
    const asterisco = page.locator('.wordmark .asterisco-icono');
    const x = await centro(letras.nth(2));
    await page.mouse.move(x.x - 30, x.y);
    await page.mouse.move(x.x, x.y, { steps: 4 });
    await page.waitForTimeout(1000);

    const alturas = [];
    for (let i = 0; i < 5; i++) alturas.push(await alzada(letras.nth(i)));
    // La "x" (debajo del mouse) sube más que todas; las de las puntas, casi nada
    expect(alturas[2]).toBeLessThan(-4);
    expect(Math.min(...alturas)).toBe(alturas[2]);
    expect(Math.abs(alturas[0])).toBeLessThan(1.5);
    expect(await giro(asterisco), 'el asterisco gira hacia el mouse').not.toBe(0);

    await page.mouse.move(x.x + 200, x.y + 120, { steps: 3 });
    await page.screenshot({ path: `${CAPTURAS}/desktop-interaccion-hero.png` });

    // Al salir del hero (por ejemplo, a la navegación) todo vuelve a su lugar
    const nav = await centro(page.locator('.nav__logo'));
    await page.mouse.move(nav.x, nav.y, { steps: 3 });
    await page.waitForTimeout(1600);
    for (let i = 0; i < 5; i++) expect(Math.abs(await alzada(letras.nth(i)))).toBeLessThan(0.3);
    expect(errores).toEqual([]);
  });

  test('tocar "Nyxum" no dispara ninguna animación, ni en el hero ni al final de la página', async ({ page }) => {
    const { errores } = vigilar(page);
    await cargar(page);

    for (const [palabra, letra] of [['.wordmark', '.wordmark__letra'], ['.pie__wordmark', '.letra']]) {
      const logo = page.locator(palabra);
      // Bajando de a poco: así se separan las letras del final, como le pasa a una persona
      if (palabra === '.pie__wordmark') await recorrer(page);
      await logo.scrollIntoViewIfNeeded();
      await page.waitForTimeout(2200); // termina de entrar
      await expect(logo.locator(letra)).toHaveCount(5);
      const punto = await centro(logo.locator(letra).first());
      await page.mouse.move(punto.x, punto.y);
      await page.waitForTimeout(1500);
      const asterisco = logo.locator('.asterisco-icono');
      const antes = await giro(asterisco);

      await page.mouse.click(punto.x, punto.y);
      await page.waitForTimeout(150);
      const saltando = await logo.locator(letra).first().evaluate((el) => getComputedStyle(el).transform);
      expect(['none', 'matrix(1, 0, 0, 1, 0, 0)'], `${palabra}: las letras no saltan`).toContain(saltando);
      await page.waitForTimeout(500);
      expect(await giro(asterisco), `${palabra}: el asterisco no gira`).toBeCloseTo(antes, 0);
    }
    expect(errores).toEqual([]);
  });

  test('botones: se acercan al mouse y el asterisco aparece como nota al pie', async ({ page }) => {
    await cargar(page);
    const boton = page.locator('.hero__texto .boton');
    const caja = await boton.boundingBox();
    await page.mouse.move(caja.x + caja.width * 0.9, caja.y + caja.height * 0.5, { steps: 4 });
    await page.waitForTimeout(1000);

    const desplazado = await boton.evaluate((el) => parseFloat(el.style.translate));
    expect(desplazado, 'el botón se corre hacia el mouse').toBeGreaterThan(3);
    const nota = await boton
      .locator('.boton__texto')
      .evaluate((el) => getComputedStyle(el, '::after').transform);
    expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(nota);
    // El nombre accesible sigue siendo el texto
    await expect(page.getByRole('link', { name: 'Contanos qué te frena' })).toBeVisible();
    await page.locator('.hero').screenshot({ path: `${CAPTURAS}/desktop-interaccion-boton.png` });
  });

  test('las tarjetas de "Así trabajamos" se acercan al mouse, con reflejo', async ({ page }) => {
    await cargar(page, '/como-trabajamos/');
    const tarjeta = page.locator('.paso--2');
    await tarjeta.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    const caja = await tarjeta.boundingBox();
    await page.mouse.move(caja.x + 10, caja.y + 10);
    await page.mouse.move(caja.x + caja.width * 0.85, caja.y + caja.height * 0.2, { steps: 5 });
    await page.waitForTimeout(1000);

    await expect(tarjeta).toHaveClass(/con-reflejo/);
    await expect(tarjeta.locator('.reflejo')).toHaveCSS('opacity', '1');
    const [x, y] = await tarjeta.evaluate((el) => el.style.translate.split(' ').map(parseFloat));
    expect(x, 'se corre hacia la derecha').toBeGreaterThan(3);
    expect(y, 'y hacia arriba').toBeLessThan(-2);
    // Solo en el plano: nada de 3D, que corta el vidrio en pantallas retina
    expect(await tarjeta.evaluate((el) => getComputedStyle(el).transform)).not.toMatch(/^matrix3d/);
    await page.locator('.pasos').screenshot({ path: `${CAPTURAS}/desktop-interaccion-tarjeta.png` });
  });

  test('navegación: un asterisco chico marca la página y sigue al mouse; el del logo gira al bajar', async ({ page }) => {
    const { errores } = vigilar(page);

    // En el inicio no hay página marcada
    await cargar(page);
    await expect(page.locator('.nav__indicador')).toBeHidden();

    await cargar(page, '/que-automatizamos/');
    const indicador = page.locator('.nav__indicador');
    const link = page.locator('.nav__links a[href="/que-automatizamos/"]');
    await expect(link).toHaveAttribute('aria-current', 'page');
    await expect(indicador).toBeVisible();
    await page.waitForTimeout(1000);
    const debajo = await centro(indicador);
    const delLink = await centro(link);
    expect(Math.abs(debajo.x - delLink.x), 'el indicador queda debajo del link').toBeLessThan(2);
    expect(debajo.y).toBeGreaterThan(delLink.y);

    // Pasar el mouse por otro link lo lleva hasta ahí; al salir, vuelve a la página actual
    const otro = page.locator('.nav__links a[href="/nosotros/"]');
    await otro.hover();
    await page.waitForTimeout(1200);
    expect(Math.abs((await centro(indicador)).x - (await centro(otro)).x)).toBeLessThan(2);
    await page.locator('.nav').screenshot({ path: `${CAPTURAS}/desktop-interaccion-nav.png` });
    await page.mouse.move(700, 600);
    await page.waitForTimeout(1200);
    expect(Math.abs((await centro(indicador)).x - (await centro(link)).x)).toBeLessThan(2);

    // El asterisco del logo gira con el scroll
    await page.evaluate(() => window.scrollTo(0, 1200));
    await page.waitForTimeout(1000);
    expect(await giro(page.locator('.nav__logo .asterisco-icono')), 'el logo giró con el scroll').toBeGreaterThan(10);
    expect(errores).toEqual([]);
  });
});

test.describe('en celulares', () => {
  test.skip(({ isMobile }) => !isMobile, 'solo táctil');

  test('sin imán ni indicador, y tocar la palabra no hace nada', async ({ page }) => {
    const { errores } = vigilar(page);
    await cargar(page);
    await expect(page.locator('.nav__indicador')).toHaveCount(0);

    await page.locator('.wordmark').tap();
    await page.waitForTimeout(150);
    const saltando = await page.locator('.wordmark__letra').first().evaluate((el) => getComputedStyle(el).transform);
    expect(saltando).toBe('none');

    await page.locator('.hero__texto .boton').tap({ trial: true });
    expect(await page.locator('.hero__texto .boton').evaluate((el) => el.style.translate)).toBe('');
    expect(errores).toEqual([]);
  });
});

test.describe('con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('nada se mueve al pasar el mouse ni al tocar', async ({ page, isMobile }) => {
    test.skip(isMobile, 'alcanza con probarlo con mouse');
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const letra = page.locator('.wordmark__letra').nth(2);
    await letra.hover();
    await page.locator('.hero__texto .boton').hover();
    await page.locator('.wordmark').click();
    await page.waitForTimeout(600);

    expect(await letra.evaluate((el) => el.getAttribute('style'))).toBeNull();
    expect(await page.locator('.wordmark .asterisco-icono').evaluate((el) => el.getAttribute('style'))).toBeNull();
    expect(await page.locator('.hero__texto .boton').evaluate((el) => el.getAttribute('style'))).toBeNull();
    const nota = await page
      .locator('.hero__texto .boton__texto')
      .evaluate((el) => getComputedStyle(el, '::after').content);
    expect(nota, 'sin asterisco al pasar el mouse').toBe('none');
    await expect(page.locator('.nav__indicador')).toHaveCount(0);
  });
});
