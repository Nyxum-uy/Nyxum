import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('con movimiento reducido, todos los títulos y textos se ven y se leen', async ({ page }, info) => {
  await page.goto('/');
  const textos = page.locator('main h1, main h2:not(.solo-lectores), main h3, main p:not(.trampa):not([hidden])');
  const cantidad = await textos.count();
  expect(cantidad).toBeGreaterThan(20);

  for (let i = 0; i < cantidad; i++) {
    const texto = textos.nth(i);
    // Los mensajes de estado del formulario están ocultos hasta que hacen falta
    if (await texto.evaluate((el) => !!el.closest('[hidden]'))) continue;
    await texto.scrollIntoViewIfNeeded();
    await expect(texto).toBeVisible();
    await expect(texto).toHaveCSS('opacity', '1');
  }
  await page.screenshot({ path: `capturas/${info.project.name}-reducido.png`, fullPage: true });
});
