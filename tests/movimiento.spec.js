import { test, expect } from '@playwright/test';
import { vigilar, recorrer, CAPTURAS } from './utilidades.js';

test('el movimiento se activa y, al recorrer la página, ningún texto queda escondido', async ({ page }) => {
  const { errores } = vigilar(page);
  await page.goto('/');

  // Lenis (scroll suave) y GSAP cargados
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  await expect(page.locator('html')).toHaveClass(/lenis/);

  await recorrer(page);

  // Todo título y párrafo terminó visible: sin transparencias ni desenfoques pendientes
  const pendientes = await page.evaluate(() =>
    [...document.querySelectorAll('main h1, main h2, main h3, main p, .palabra, [data-revelar]')]
      // "Hoy: …" del caos se apaga a propósito cuando aparece "Con Nexus: …"
      .filter((el) => !el.closest('[hidden], .mini, .solo-lectores, .trampa, .caos--animado .caos__antes'))
      .filter((el) => {
        const estilo = getComputedStyle(el);
        return estilo.opacity !== '1' || (estilo.filter !== 'none' && estilo.filter !== 'blur(0px)');
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}: "${el.textContent.trim().slice(0, 40)}"`),
  );
  expect(pendientes, 'textos que quedaron escondidos').toEqual([]);
  expect(errores, 'errores en la consola').toEqual([]);
});

test('los títulos se dividen en palabras sin perder su texto para lectores de pantalla', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  const titulo = page.locator('#automatiza-titulo');
  // Cada sección se arma recién cuando se acerca a la pantalla
  await expect(titulo.locator('.palabra')).toHaveCount(0);
  await titulo.scrollIntoViewIfNeeded();
  await expect(titulo.locator('.palabra')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Qué automatizamos' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(/^Nexus\s+Lo repetitivo, resuelto\.$/);
});

test('las mini-interfaces se animan solas en pantalla', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  const celda = page.locator('.celda--reportes');
  await celda.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const antes = await celda.locator('.barras span').last().evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(900);
  const despues = await celda.locator('.barras span').last().evaluate((el) => getComputedStyle(el).transform);
  expect(despues, 'las barras crecen').not.toBe(antes);
  await page.locator('.automatiza').screenshot({ path: `${CAPTURAS}/${info.project.name}-mini-interfaces.png` });
});

test('del caos al nexo: la sección se fija y los círculos forman el asterisco', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  await expect(page.locator('.caos')).toHaveClass(/caos--animado/);

  // ScrollTrigger envuelve la sección en un espaciador y le da el alto del tramo
  // fijado en el cuadro siguiente a armarse: se espera a que lo tenga
  await page
    .waitForFunction(() => {
      const seccion = document.querySelector('.caos');
      return seccion.parentElement.offsetHeight > seccion.offsetHeight;
    })
    .catch(() => {});

  // Dónde empieza el tramo fijado y cuánto dura
  const { inicio, largo } = await page.evaluate(() => {
    const seccion = document.querySelector('.caos');
    const espaciador = seccion.parentElement;
    return {
      inicio: espaciador.getBoundingClientRect().top + window.scrollY,
      largo: espaciador.offsetHeight - seccion.offsetHeight,
    };
  });
  expect(largo, 'la sección queda fijada un tramo').toBeGreaterThan(400);

  const opacidad = (selector) => page.locator(selector).evaluate((el) => Number(getComputedStyle(el).opacity));
  const ir = async (progreso, nombre) => {
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(inicio + largo * progreso));
    await page.waitForTimeout(1500); // el scrub alcanza la posición
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-caos-${nombre}.png` });
  };

  await ir(0, '1-inicio');
  expect(await opacidad('.caos__circulo--1')).toBe(1);
  expect(await opacidad('.caos__despues .caos__frase')).toBe(0);

  await ir(0.35, '2-convergen');
  await ir(0.6, '3-brazos');
  await ir(1, '4-asterisco');
  expect(await opacidad('.caos__circulo--1')).toBe(0);
  expect(await opacidad('.caos__antes .caos__frase')).toBe(0);
  expect(await opacidad('.caos__despues .caos__frase')).toBe(1);
  expect(await opacidad('.caos__tinte')).toBe(1);
});

test.describe('con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('no se descarga GSAP ni Lenis y el scroll es el normal', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect(pedidos.filter((url) => /movimiento/.test(url))).toEqual([]);
    await expect(page.locator('html')).not.toHaveClass(/lenis/);
  });
});
