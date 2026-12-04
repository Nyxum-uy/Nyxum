import { test, expect } from '@playwright/test';
import { vigilar, CAPTURAS } from './utilidades.js';

test('el fondo vivo aparece en el hero y se muda a la banda', async ({ page }, info) => {
  const { errores } = vigilar(page);
  await page.goto('/');

  // Llega después de la carga, sin trabar el arranque
  await expect(page.locator('html')).toHaveAttribute('data-shader', 'activo', { timeout: 10_000 });
  const lienzo = page.locator('canvas.shader');
  await expect(lienzo).toHaveCount(1);
  await expect(page.locator('.hero__fondo > canvas.shader')).toHaveClass(/shader--listo/);

  // En el hero se dibuja a menos resolución que la pantalla (el degradado es difuso)
  const { ancho, anchoCss } = await lienzo.evaluate((c) => ({ ancho: c.width, anchoCss: c.clientWidth }));
  expect(ancho).toBeLessThan(anchoCss);

  await page.waitForTimeout(1500); // termina el fundido de entrada
  await page.locator('.hero').screenshot({ path: `${CAPTURAS}/${info.project.name}-shader-hero.png` });

  // Un solo lienzo: cuando la banda está a la vista, se muda ahí
  await page.locator('.banda').scrollIntoViewIfNeeded();
  await expect(page.locator('.banda > canvas.shader')).toHaveCount(1);
  await page.waitForTimeout(800);
  await page.locator('.banda').screenshot({ path: `${CAPTURAS}/${info.project.name}-shader-banda.png` });

  expect(errores, 'errores en la consola').toEqual([]);
});

test('sin WebGL queda el degradado estático, sin errores', async ({ page }) => {
  const { errores } = vigilar(page);
  // Simula un navegador sin WebGL 2
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
      return tipo === 'webgl2' ? null : original.call(this, tipo, ...resto);
    };
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-shader', 'estatico', { timeout: 10_000 });
  await expect(page.locator('canvas.shader')).toHaveCount(0);
  // El fondo de CSS sigue ahí
  const fondo = await page.locator('.hero__fondo').evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(fondo).toContain('radial-gradient');
  expect(errores, 'errores en la consola').toEqual([]);
});

test.describe('con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('el shader ni se descarga', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2500); // pasado el momento en que se cargaría
    expect(pedidos.filter((url) => /hero-shader/.test(url))).toEqual([]);
    await expect(page.locator('canvas.shader')).toHaveCount(0);
  });
});
