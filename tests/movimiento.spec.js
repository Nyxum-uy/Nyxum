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
      .filter((el) => !el.closest('[hidden], .mini, .solo-lectores, .trampa'))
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
