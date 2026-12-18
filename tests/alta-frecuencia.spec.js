import { test, expect, chromium } from '@playwright/test';

// Pantallas de 120, 144, 240 Hz: todo tiene que moverse igual que a 60, ni más rápido ni
// más lento (si algo avanza "por cuadro" y no "por tiempo", a 144 Hz va 2,4 veces más
// rápido). Se compara el sitio en un Chrome normal (60 Hz) contra uno sin límite de cuadros
// (cientos por segundo: más exigente que cualquier pantalla real).
//
// Va con las de fluidez (npm run test:fluidez, de a una): con la compu ocupada en otras
// pruebas, el Chrome sin límite no llega a ir más rápido que 60 y la prueba no dice nada.

const SIN_LIMITE = ['--disable-frame-rate-limit', '--disable-gpu-vsync'];

/** Mide en un Chrome nuevo: cuadros por segundo, cuántas veces dibuja el fondo, el scroll y la cinta. */
async function medir(baseURL, args) {
  const navegador = await chromium.launch({ args });
  try {
    const page = await navegador.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(() => {
      window.__dibujos = 0;
      const original = WebGL2RenderingContext.prototype.drawArrays;
      WebGL2RenderingContext.prototype.drawArrays = function (...a) {
        window.__dibujos++;
        return original.apply(this, a);
      };
    });
    await page.goto(baseURL);
    await page.waitForSelector('html.con-movimiento');
    await page.mouse.move(400, 300); // primer gesto: arranca el fondo vivo
    await page.waitForTimeout(3000);

    const pantalla = await page.evaluate(
      () =>
        new Promise((listo) => {
          let cuadros = 0;
          const dibujos = window.__dibujos;
          const inicio = performance.now();
          const contar = () => {
            cuadros++;
            if (performance.now() - inicio < 2000) return requestAnimationFrame(contar);
            listo({ fps: cuadros / 2, dibujosPorSegundo: (window.__dibujos - dibujos) / 2 });
          };
          requestAnimationFrame(contar);
        }),
    );

    // Scroll suave (Lenis): una ruedita de 600 px, dónde queda y cuándo frena
    await page.mouse.wheel(0, 600);
    const scroll = await page.evaluate(
      () =>
        new Promise((listo) => {
          const inicio = performance.now();
          let ultimoY = window.scrollY;
          let quieto = inicio;
          const mirar = () => {
            const ahora = performance.now();
            if (window.scrollY !== ultimoY) [ultimoY, quieto] = [window.scrollY, ahora];
            if (ahora - quieto > 300) return listo({ y: window.scrollY, frena: quieto - inicio });
            requestAnimationFrame(mirar);
          };
          requestAnimationFrame(mirar);
        }),
    );

    // Cinta de tareas: un scroll parejo de 400 ms y su velocidad 0,5 s y 0,7 s después de empezar
    await page.goto(new URL('que-automatizamos/', baseURL).href);
    await page.waitForSelector('html.con-movimiento');
    await page.evaluate(() => document.querySelector('[data-cinta]').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(1500);
    const cinta = await page.evaluate(
      () =>
        new Promise((listo) => {
          const animacion = () =>
            document.querySelector('[data-cinta]').getAnimations({ subtree: true }).find((a) => a.animationName === 'cinta-avanza');
          const inicio = performance.now();
          const y0 = window.scrollY;
          const muestras = {};
          // En cada cuadro, el scroll va donde tiene que estar según el reloj (1,5 px por ms
          // durante 400 ms): el mismo recorrido en los dos Chrome, vayan a los Hz que vayan
          const empujar = () => {
            const t = Math.min(performance.now() - inicio, 400);
            window.scrollTo(0, y0 + 1.5 * t);
            if (t < 400) requestAnimationFrame(empujar);
          };
          requestAnimationFrame(empujar);
          const mirar = () => {
            const t = performance.now() - inicio;
            for (const m of [500, 700]) if (t >= m && muestras[m] === undefined) muestras[m] = animacion()?.playbackRate ?? 1;
            if (t < 800) return requestAnimationFrame(mirar);
            listo(muestras);
          };
          requestAnimationFrame(mirar);
        }),
    );
    return { ...pantalla, scroll, cinta };
  } finally {
    await navegador.close();
  }
}

test('pantallas de muchos Hz: el scroll, la cinta y el fondo se mueven igual que a 60 Hz', { tag: '@fluidez' }, async ({ baseURL }, info) => {
  test.skip(info.project.name !== 'desktop', 'una sola vez, con Chrome');
  test.setTimeout(120_000);

  const a60 = await medir(baseURL, []);
  const rapido = await medir(baseURL, SIN_LIMITE);
  info.annotations.push({ type: 'alta-frecuencia', description: JSON.stringify({ a60, rapido }) });

  test.skip(rapido.fps < 90, `esta compu no pasó de ${Math.round(rapido.fps)} cuadros por segundo sin límite: no se puede comparar`);

  // El fondo vivo: no dibuja de más (unas 100 veces por segundo como mucho), pero sí seguido
  expect(rapido.dibujosPorSegundo, 'el fondo no dibuja en cada cuadro').toBeLessThanOrEqual(110);
  expect(rapido.dibujosPorSegundo, 'el fondo sigue fluido').toBeGreaterThanOrEqual(45);

  // El scroll suave llega al mismo lugar y tarda lo mismo
  expect(Math.abs(rapido.scroll.y - a60.scroll.y), 'el scroll llega al mismo lugar').toBeLessThan(5);
  expect(Math.abs(rapido.scroll.frena - a60.scroll.frena), 'el scroll tarda lo mismo en frenar').toBeLessThan(300);

  // La cinta se acelera y vuelve a su ritmo igual (a 60 Hz: ~×2,1 a los 0,5 s, ~×1,4 a los 0,7 s)
  expect(Math.abs(rapido.cinta[500] - a60.cinta[500]), 'la cinta frena igual (0,5 s)').toBeLessThan(0.4);
  expect(Math.abs(rapido.cinta[700] - a60.cinta[700]), 'la cinta frena igual (0,7 s)').toBeLessThan(0.25);
});
