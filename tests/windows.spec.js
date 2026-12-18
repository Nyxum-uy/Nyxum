import { test, expect } from '@playwright/test';
import { recorrer, PAGINAS } from './utilidades.js';

// Lo que cambia en Windows y no se ve probando en una Mac:
//   - las barras de scroll ocupan lugar (17 px) en vez de flotar encima,
//   - la ruedita del mouse salta de a 100 px por muesca (en la Mac el trackpad desliza),
//   - el zoom del sistema viene en 125% o 150% (cada píxel de la página son 1,25 o 1,5).
// El resto de las pruebas también corre en el proyecto "windows" (1536 × 864 al 125%).
// Corren en Chromium, el motor de Chrome y Edge, que es lo que más se usa en Windows.

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'windows', 'solo en el proyecto windows (Chromium, como Chrome y Edge)');
});

test.describe('barras de scroll de Windows', () => {
  // Una barra de 17 px que ocupa lugar, como la de Windows. Se agrega con un estilo propio
  // de la prueba: la CSP del sitio no lo dejaría, así que solo acá se la saltea.
  test.use({ bypassCSP: true });

  test('con la barra de scroll ocupando lugar, nada se sale de la pantalla', async ({ page }) => {
    test.setTimeout(PAGINAS.length * 15_000);
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const estilo = document.createElement('style');
        estilo.textContent = '::-webkit-scrollbar { width: 17px; height: 17px; } ::-webkit-scrollbar-thumb { background: #888; }';
        document.head.append(estilo);
      });
    });
    for (const { ruta } of PAGINAS) {
      await page.goto(ruta);
      await recorrer(page);
      const { barra, contenido, visible } = await page.evaluate(() => ({
        barra: window.innerWidth - document.documentElement.clientWidth,
        contenido: document.documentElement.scrollWidth,
        visible: document.documentElement.clientWidth,
      }));
      expect(barra, `${ruta}: la barra de scroll ocupa lugar`).toBeGreaterThan(10);
      expect(contenido, `${ruta}: hay contenido que se sale (aparecería scroll de costado)`).toBeLessThanOrEqual(visible);
    }
  });
});

test('la ruedita de Windows (saltos de 100 px) baja suave, sin saltos', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  await page.mouse.move(700, 400);
  await page.waitForTimeout(1500);

  // Se anota cuánto baja la página en cada cuadro, y cuánto pidió bajar la ruedita
  // (con el zoom del sistema en 125%, una muesca de 100 px son 80 px de la página)
  await page.evaluate(() => {
    window.__pasos = [];
    window.__pedido = 0;
    addEventListener('wheel', (e) => (window.__pedido += e.deltaY), { passive: true });
    let anterior = window.scrollY;
    const anotar = () => {
      window.__pasos.push(window.scrollY - anterior);
      anterior = window.scrollY;
      if (window.__pasos.length < 200) requestAnimationFrame(anotar);
    };
    requestAnimationFrame(anotar);
  });
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(1500);
  const { pasos, y, pedido } = await page.evaluate(() => ({ pasos: window.__pasos, y: window.scrollY, pedido: window.__pedido }));

  // Llega justo adonde pidió la ruedita, y cada muesca se reparte en varios cuadros
  expect(Math.abs(y - pedido), 'baja lo que pidió la ruedita').toBeLessThan(3);
  expect(Math.max(...pasos), 'ningún cuadro salta una muesca entera').toBeLessThan(pedido / 8);
  expect(pasos.filter((p) => p > 0).length, 'el movimiento se reparte en muchos cuadros').toBeGreaterThan(20);
});

test.describe('zoom del sistema en 150% (1920 × 1080 → 1280 × 720)', () => {
  test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });

  test('el hero entra en la primera pantalla y nada se sale en ninguna página', async ({ page }) => {
    test.setTimeout(PAGINAS.length * 15_000);
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    // Lo que tiene que verse sin bajar: el título y el botón principal
    const boton = page.locator('.hero a.boton, .hero .boton').first();
    await expect(page.locator('h1')).toBeInViewport();
    await expect(boton).toBeInViewport();

    for (const { ruta } of PAGINAS) {
      await page.goto(ruta);
      await recorrer(page);
      const { ancho, contenido } = await page.evaluate(() => ({ ancho: window.innerWidth, contenido: document.documentElement.scrollWidth }));
      expect(contenido, `${ruta}: hay contenido que se sale`).toBeLessThanOrEqual(ancho);
    }
  });
});
