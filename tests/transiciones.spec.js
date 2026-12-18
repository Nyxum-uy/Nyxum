import { test, expect } from '@playwright/test';
import { vigilar } from './utilidades.js';

// El paso de una página a otra desde la navegación de arriba (src/styles/transiciones.css,
// src/llegada-interna.js). Una persona casi siempre mueve el mouse mientras cambia la
// página: las pruebas lo hacen también, porque es lo que hace que Chrome saltee su transición.

/** Anota, desde antes del primer cuadro de cada página, lo que importa de la llegada. */
async function anotarLlegadas(page) {
  await page.addInitScript(() => {
    window.__llegada = { navRepite: false, primerCuadro: null, claseAntes: null, transicion: null, lenis: null };
    requestAnimationFrame((t) => {
      window.__llegada.primerCuadro = t;
      window.__llegada.claseAntes = document.documentElement.classList.contains('llegada-interna');
    });
    addEventListener('pagereveal', (e) => (window.__llegada.transicion = !!e.viewTransition));
    document.addEventListener('animationstart', (e) => e.animationName === 'nav-entra' && (window.__llegada.navRepite = true), true);
    new MutationObserver(() => {
      if (window.__llegada.lenis === null && document.documentElement?.classList.contains('lenis')) window.__llegada.lenis = performance.now();
    }).observe(document, { attributes: true, subtree: true });
  });
}

const PASOS = [
  ['/', 'Cómo trabajamos', '/como-trabajamos/'],
  ['/como-trabajamos/', 'Qué automatizamos', '/que-automatizamos/'],
  ['/que-automatizamos/', 'Quiénes somos', '/nosotros/'],
  ['/nosotros/', 'N', '/'],
  ['/', 'Hablemos', '/contacto/'],
];

test.describe('pasar de página desde la navegación', () => {
  test.skip(({ isMobile }) => isMobile, 'con mouse (en el celular los links están en el menú)');

  test('la página nueva siempre entra animada, la navegación no repite su entrada y no hay errores', async ({ page }) => {
    test.setTimeout(90_000);
    const { errores } = vigilar(page);
    await anotarLlegadas(page);

    for (const [desde, link, hasta] of PASOS) {
      await page.goto(desde);
      await page.waitForTimeout(1500);
      const nav = page.locator('.nav');
      const destino =
        link === 'N' ? nav.locator('.nav__logo') : link === 'Hablemos' ? nav.getByRole('link', { name: 'Hablemos' }) : nav.getByRole('link', { name: link, exact: true });
      const caja = await destino.boundingBox();
      await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2, { steps: 4 });
      await page.waitForTimeout(200);
      await page.mouse.down();
      await page.mouse.up();
      // La persona sigue moviendo el mouse mientras cambia la página
      for (let i = 0; i < 10; i++) {
        await page.mouse.move(caja.x + i * 25, caja.y + 120 + i * 20).catch(() => {});
        await page.waitForTimeout(40);
      }
      await page.waitForURL(`**${hasta}`);
      await page.waitForTimeout(1600);

      const llegada = await page.evaluate(() => ({
        ...window.__llegada,
        sinTransicion: document.documentElement.classList.contains('sin-transicion'),
      }));
      // La marca de llegada ya estaba antes del primer cuadro: la navegación queda quieta
      expect(llegada.claseAntes, `${desde} → ${hasta}: marca de llegada antes del primer cuadro`).toBe(true);
      expect(llegada.navRepite, `${desde} → ${hasta}: la navegación repitió su entrada`).toBe(false);
      // Con la transición del navegador o, si la salteó, con la entrada propia del contenido
      if (llegada.transicion !== null) {
        expect(llegada.transicion || llegada.sinTransicion, `${desde} → ${hasta}: la página entró sin animación`).toBe(true);
      }
      // El movimiento (GSAP, Lenis) se arma recién cuando terminó la entrada (0,8 s)
      expect(llegada.lenis - llegada.primerCuadro, `${desde} → ${hasta}: el movimiento se armó en medio de la entrada`).toBeGreaterThan(700);
    }
    expect(errores, 'errores en la consola').toEqual([]);
  });
});

test('al entrar desde afuera del sitio, la navegación hace su entrada y no hay marca de llegada', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/llegada-interna/);
  await expect(page.locator('html')).not.toHaveClass(/sin-transicion/);
});
