import { test, expect } from '@playwright/test';
import { vigilar, CAPTURAS } from './utilidades.js';

// El fondo vivo arranca con el primer gesto de la persona (src/comun.js)
async function usarLaPagina(page) {
  await page.mouse.move(200, 200);
  await page.mouse.move(400, 300);
}

test('el fondo vivo espera al primer gesto, aparece en el hero y se muda a la banda', async ({ page }, info) => {
  const { errores } = vigilar(page);
  const pedidos = [];
  page.on('request', (r) => pedidos.push(r.url()));
  await page.goto('/');
  await page.waitForLoadState('load');
  await page.waitForTimeout(1500);

  // Sin tocar nada, se ve el degradado estático
  await expect(page.locator('canvas.shader')).toHaveCount(0);

  await usarLaPagina(page);
  await expect(page.locator('html')).toHaveAttribute('data-shader', 'activo', { timeout: 10_000 });
  const lienzo = page.locator('canvas.shader');
  await expect(lienzo).toHaveCount(1);
  await expect(page.locator('.hero__fondo > canvas.shader')).toHaveClass(/shader--listo/);
  // En Chrome y Edge dibuja en otro hilo, que no traba la página; en Firefox y Safari
  // dibuja la página (js/hero-shader.js explica por qué)
  const puedeEnWorker = await page.evaluate(
    () => 'userAgentData' in navigator && 'transferControlToOffscreen' in HTMLCanvasElement.prototype,
  );
  expect(pedidos.some((url) => /shader-worker/.test(url)), 'el worker del fondo vivo').toBe(puedeEnWorker);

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

test('cada página interior tiene su fondo vivo en la cabecera', async ({ page }) => {
  const { errores } = vigilar(page);
  for (const ruta of ['/como-trabajamos/', '/que-automatizamos/', '/contacto/']) {
    await page.goto(ruta);
    await page.waitForLoadState('load');
    await usarLaPagina(page);
    await expect(page.locator('.cabecera__fondo > canvas.shader')).toHaveClass(/shader--listo/, { timeout: 10_000 });
  }
  expect(errores, 'errores en la consola').toEqual([]);
});

test('sin WebGL queda el degradado estático, sin errores', async ({ page }) => {
  const { errores } = vigilar(page);
  // Simula un navegador sin WebGL 2 (ni en la página ni desde un worker)
  await page.addInitScript(() => {
    delete HTMLCanvasElement.prototype.transferControlToOffscreen;
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
      return tipo === 'webgl2' ? null : original.call(this, tipo, ...resto);
    };
  });
  await page.goto('/');
  await page.waitForLoadState('load');
  await usarLaPagina(page);
  await expect(page.locator('html')).toHaveAttribute('data-shader', 'estatico', { timeout: 10_000 });
  await expect(page.locator('canvas.shader')).toHaveCount(0);
  // El fondo de CSS sigue ahí
  const fondo = await page.locator('.hero__fondo').evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(fondo).toContain('radial-gradient');
  expect(errores, 'errores en la consola').toEqual([]);
});

test('en un equipo muy lento se retira enseguida y vuelve el degradado estático', async ({ page }) => {
  const { errores } = vigilar(page);
  // Dibuja la página (sin worker) y cada cuadro tarda 200 ms (5 por segundo)
  await page.addInitScript(() => {
    delete HTMLCanvasElement.prototype.transferControlToOffscreen;
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => setTimeout(() => original(fn), 200);
  });
  await page.goto('/');
  await page.waitForLoadState('load');
  await usarLaPagina(page);
  await expect(page.locator('html')).toHaveAttribute('data-shader', 'activo', { timeout: 10_000 });
  await expect(page.locator('html')).toHaveAttribute('data-shader', 'estatico', { timeout: 10_000 });
  await expect(page.locator('canvas.shader')).toHaveCount(0, { timeout: 5_000 });
  expect(errores, 'errores en la consola').toEqual([]);
});

test.describe('con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('el shader ni se descarga', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await usarLaPagina(page);
    await page.waitForTimeout(2500); // pasado el momento en que se cargaría
    expect(pedidos.filter((url) => /hero-shader|shader-worker|shader-dibujo/.test(url))).toEqual([]);
    await expect(page.locator('canvas.shader')).toHaveCount(0);
  });
});
