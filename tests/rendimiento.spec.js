import { test, expect } from '@playwright/test';
import { recorrer, PAGINAS } from './utilidades.js';

// Desenfoques grandes: un filter: blur() (o backdrop-filter) sobre un área grande hace que
// el navegador lo recalcule a cada paso del scroll. En pantallas Retina, Safari bajaba a
// ~35 cuadros por segundo en Quiénes somos por un resplandor con blur(40px) (ver la nota
// en tokens.css). Las pruebas de fluidez no lo ven: corren sin placa de video real y con
// pantalla común. Esta revisa cada página ya quieta: nada grande puede quedar desenfocado.
// (Las entradas que pasan de borroso a nítido duran un instante y al terminar no dejan nada.)

const AREA_MAXIMA = 0.2; // de la pantalla

test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'una vez alcanza: es CSS');

test('ningún elemento grande queda con desenfoque (filter o backdrop-filter blur)', async ({ page }) => {
  test.setTimeout(PAGINAS.length * 15_000);
  for (const { ruta } of PAGINAS) {
    await page.goto(ruta);
    await recorrer(page);
    await page.waitForTimeout(1500); // que terminen las entradas
    const grandes = await page.evaluate((maxima) => {
      const pantalla = window.innerWidth * window.innerHeight;
      const encontrados = [];
      for (const el of document.querySelectorAll('body *')) {
        const caja = el.getBoundingClientRect();
        for (const parte of [null, '::before', '::after']) {
          const estilo = getComputedStyle(el, parte);
          if (parte && estilo.content === 'none') continue;
          const desenfoque = [estilo.filter, estilo.backdropFilter, estilo.webkitBackdropFilter].some((f) => f && /blur\((?!0)/.test(f));
          if (!desenfoque) continue;
          // El pseudo-elemento ocupa como mucho lo que su elemento más lo que se salga:
          // se mide el elemento (alcanza para detectar capas que cubren media pantalla)
          const ancho = parte ? Math.max(caja.width, parseFloat(estilo.width) || 0) : caja.width;
          const alto = parte ? Math.max(caja.height, parseFloat(estilo.height) || 0) : caja.height;
          const proporcion = (ancho * alto) / pantalla;
          if (proporcion > maxima) encontrados.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}${parte ?? ''} (${Math.round(proporcion * 100)}% de la pantalla)`);
        }
      }
      return encontrados;
    }, AREA_MAXIMA);
    expect(grandes, `${ruta}: desenfoques grandes (en Retina traban el scroll)`).toEqual([]);
  }
});
