import { test, expect } from '@playwright/test';
import { recorrer, CAPTURAS, PAGINAS } from './utilidades.js';

// Formatos: que la página se vea bien en cada pantalla, no solo en 1440 y 390.

/** Elementos que se salen por el costado (los culpables de un scroll horizontal). */
const quienesSeSalen = (page) =>
  page.evaluate(() => {
    const ancho = document.documentElement.clientWidth;
    // Si la página no se puede mover de costado, no hay nada que buscar (lo fijo, como el
    // cursor con el asterisco, puede asomar por un borde sin generar scroll)
    if (document.documentElement.scrollWidth <= ancho) return [];
    return [...document.querySelectorAll('body *')]
      // La trampa para bots y el texto para lectores de pantalla van fuera de la vista a propósito
      .filter((el) => !el.closest('.trampa, .solo-lectores'))
      .filter((el) => {
        // Lo que está recortado a propósito por un padre con overflow no cuenta
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const o = getComputedStyle(p);
          if (/(hidden|clip|auto|scroll)/.test(o.overflowX)) return false;
        }
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > ancho + 1 || r.left < -1);
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} (${Math.round(el.getBoundingClientRect().right)}px)`);
  });

// Pantallas de compu comunes en Windows y en Mac (la de 1440 ya la prueban los proyectos "desktop")
const COMPUS = [
  { nombre: 'notebook-windows-1366', width: 1366, height: 768 },
  { nombre: 'macbook-air-1280', width: 1280, height: 800 },
  { nombre: 'monitor-1920', width: 1920, height: 1080 },
  { nombre: 'tablet-768', width: 768, height: 1024 },
];

test.describe('pantallas de compu y tablet', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName !== 'chromium', 'alcanza con Chrome; los demás motores ya prueban 1440');

  for (const { nombre, width, height } of COMPUS) {
    test(`${nombre}: nada se sale de la pantalla y el hero entra entero`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height });
      for (const { ruta, nombre: pagina } of PAGINAS) {
        await page.goto(ruta);
        await page.waitForTimeout(1500);
        if (pagina === 'inicio') {
          await page.screenshot({ path: `${CAPTURAS}/formato-${nombre}-inicio.png` });
          // El título y el botón principal se ven sin bajar
          await expect(page.locator('h1')).toBeInViewport();
          await expect(page.locator('.hero').getByRole('link', { name: /Contanos qué te frena/ }).first()).toBeInViewport();
        }
        await recorrer(page);
        expect(await quienesSeSalen(page), `${ruta}: se sale de la pantalla`).toEqual([]);
      }
    });
  }
});

test.describe('celular', () => {
  test.skip(({ isMobile }) => !isMobile, 'solo en el celular');

  test('los botones y links se pueden tocar con el dedo (mínimo 24 px, WCAG 2.5.8)', async ({ page }) => {
    test.setTimeout(PAGINAS.length * 15_000); // recorre todas las páginas
    for (const { ruta } of PAGINAS) {
      await page.goto(ruta);
      await recorrer(page);
      const chicos = await page.evaluate(() =>
        [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [role="button"]')]
          .filter((el) => !el.closest('[hidden], .solo-lectores, .trampa') && el.checkVisibility?.())
          // Los links dentro de un párrafo quedan exceptuados por la norma
          .filter((el) => !(el.tagName === 'A' && el.closest('p, li, label') && el.closest('p, li, label').textContent.trim().length > el.textContent.trim().length + 10))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && (r.width < 24 || r.height < 24);
          })
          .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || el.name || '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`),
      );
      expect(chicos, `${ruta}: cosas difíciles de tocar`).toEqual([]);
    }
  });

  test('ningún texto queda tan chico que no se lea (mínimo 12 px)', async ({ page }) => {
    test.setTimeout(PAGINAS.length * 15_000); // recorre todas las páginas
    for (const { ruta } of PAGINAS) {
      await page.goto(ruta);
      await recorrer(page);
      const chicos = await page.evaluate(() =>
        [...document.querySelectorAll('main *, .pie *, .nav *')]
          .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
          .filter((el) => !el.closest('[hidden], .solo-lectores, .trampa, [aria-hidden="true"]') && el.checkVisibility?.())
          // Las mini-interfaces son dibujos de una pantalla (role="img", con su descripción)
          .filter((el) => !el.closest('[role="img"]'))
          .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 12)
          .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${el.textContent.trim().slice(0, 25)}" ${getComputedStyle(el).fontSize}`),
      );
      expect(chicos, `${ruta}: textos muy chicos`).toEqual([]);
    }
  });

  test('acostado: nada se sale de la pantalla', async ({ page, viewport }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
    for (const { ruta, nombre } of PAGINAS) {
      await page.goto(ruta);
      await page.waitForTimeout(1200);
      if (nombre === 'inicio') await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-acostado-inicio.png` });
      await recorrer(page);
      expect(await quienesSeSalen(page), `${ruta}: se sale de la pantalla`).toEqual([]);
    }
  });
});
