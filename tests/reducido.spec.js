import { test, expect } from '@playwright/test';
import { PAGINAS } from './utilidades.js';

test.use({ reducedMotion: 'reduce' });

for (const { ruta, nombre } of PAGINAS) {
  test(`${nombre}: con movimiento reducido, todos los títulos y textos se ven y se leen`, async ({ page }, info) => {
    await page.goto(ruta);
    const textos = page.locator('main h1, main h2:not(.solo-lectores), main h3, main p:not(.trampa):not([hidden]), main li');
    const cantidad = await textos.count();
    expect(cantidad).toBeGreaterThan(1);

    for (let i = 0; i < cantidad; i++) {
      const texto = textos.nth(i);
      // Los mensajes de estado del formulario están ocultos hasta que hacen falta, las
      // respuestas de las preguntas y los renglones del índice, hasta que se abren, y la
      // cinta repite su lista para lectores de pantalla una sola vez
      if (await texto.evaluate((el) => !!el.closest('[hidden], details:not([open]) > :not(summary), [aria-hidden="true"]'))) continue;
      await texto.scrollIntoViewIfNeeded();
      await expect(texto).toBeVisible();
      await expect(texto).toHaveCSS('opacity', '1');
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `capturas/${info.project.name}-reducido-${nombre}.png` });
  });
}

test('con movimiento reducido, la cinta de tareas se muestra quieta, sin repetir', async ({ page }) => {
  await page.goto('/que-automatizamos/');
  await expect(page.locator('[data-cinta-control]')).toBeHidden();
  const grupos = page.locator('.cinta__grupo');
  const visibles = await grupos.evaluateAll((lista) => lista.filter((g) => getComputedStyle(g).display !== 'none').length);
  expect(visibles, 'un solo grupo por fila').toBe(2);
});
