import { test, expect } from '@playwright/test';
import { vigilar, acercarse } from './utilidades.js';

// Quiénes somos: qué es Nyxum, la entrada de diccionario de "nexo", cómo pensamos y las
// dos personas. Y la navegación: "Quiénes somos" está en la barra; Contacto ya no (lleva
// ahí "Hablemos"), pero sigue en el pie.

test('Quiénes somos: las personas con nombre, rol y texto, sin datos pendientes', async ({ page }) => {
  const { errores } = vigilar(page);
  await page.goto('/nosotros/');
  for (const nombre of ['Stefano Prosdócimo', 'Francisco Puchala']) {
    const persona = page.locator('.equipo__persona', { has: page.getByRole('heading', { name: nombre }) });
    await expect(persona).toHaveCount(1);
    await expect(persona.locator('.equipo__rol')).not.toBeEmpty();
    await expect(persona.locator('.equipo__texto')).not.toBeEmpty();
  }
  expect(await page.locator('main').innerText()).not.toContain('dato pendiente');
  expect(errores).toEqual([]);
});

test('Quiénes somos: "nexo" se arma al llegar y queda entera y nítida', async ({ page }, info) => {
  const { errores } = vigilar(page);
  await page.goto('/nosotros/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  const entrada = page.locator('[data-nexo]');
  // Para lectores de pantalla, el título es la palabra entera
  await expect(page.getByRole('heading', { name: 'nexo', exact: true })).toHaveCount(1);

  await acercarse(page, entrada, 0.6);
  // Cuando termina, no queda ningún estilo de la animación: todo se ve como dice el CSS
  await expect
    .poll(() => entrada.evaluate((el) => [...el.querySelectorAll('.nexo__silaba, .nexo__union .asterisco-icono, [data-nexo-parte]')].filter((p) => p.style.cssText).length), { timeout: 6000 })
    .toBe(0);
  const visibles = await entrada.evaluate((el) =>
    [...el.querySelectorAll('.nexo__silaba, [data-nexo-parte]')].every((p) => getComputedStyle(p).opacity === '1'),
  );
  expect(visibles, 'todas las partes de la entrada se ven').toBe(true);
  await entrada.screenshot({ path: `capturas/${info.project.name}-nosotros-nexo.png` });
  expect(errores).toEqual([]);
});

test('la barra lleva a Quiénes somos; Contacto queda en "Hablemos" y en el pie', async ({ page }) => {
  await page.goto('/');
  const lista = page.locator('#nav-links');
  await expect(lista.locator('a[href="/nosotros/"]')).toHaveText('Quiénes somos');
  await expect(lista.locator('a[href="/contacto/"]')).toHaveCount(0);
  await expect(page.locator('.nav a.boton[href="/contacto/"]')).toHaveText('Hablemos');
  await expect(page.locator('.pie a[href="/contacto/"]').first()).toBeAttached();
});
