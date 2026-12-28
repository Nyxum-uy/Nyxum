import { test, expect } from '@playwright/test';
import { vigilar, CAPTURAS, tab } from './utilidades.js';

// Inicio: "Cómo trabajamos" y "Qué automatizamos" se abren ahí mismo, con una animación
// que se maneja (js/explicadores.js); las escenas de "Tus datos, cuidados"
// (js/seguridad.js) y el cursor con el asterisco (js/cursor.js).

const renglon = (page, n) => page.locator('.indice__item').nth(n);
const pasoActual = (page) => page.locator('.recorrido__parada[aria-current="step"]');

/** Lleva el índice a la pantalla (las secciones de arriba cambian de alto al dibujarse). */
async function irAlIndice(page) {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => document.querySelector('.indice').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(400);
  }
}

test.describe('índice que se abre ahí mismo', () => {
  test('"Cómo trabajamos" se abre en el lugar, sin ir a otra página, y se cierra', async ({ page }, info) => {
    const { errores } = vigilar(page);
    await irAlIndice(page);
    const direccion = page.url();

    // Se nota que se puede tocar; abierto, la pista cambia por "Cerrar"
    const pista = renglon(page, 0).locator('.indice__pista');
    await expect(pista.locator('.indice__pista-abrir')).toHaveCSS('opacity', '1');
    await expect(pista.locator('.indice__pista-abrir')).toHaveText('Tocá para ver');

    await renglon(page, 0).locator('summary').click();
    await expect(renglon(page, 0)).toHaveAttribute('open', '');
    await expect(pista.locator('.indice__pista-abrir')).toHaveCSS('opacity', '0');
    await expect(pista.locator('.indice__pista-cerrar')).toHaveCSS('opacity', '1');
    await expect(page.locator('.recorrido')).toBeVisible();
    await expect(page.locator('[data-recorrido-titulo]')).toHaveText('Diagnóstico');
    expect(page.url(), 'no cambia de página').toBe(direccion);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-indice-recorrido.png` });

    // El link de adentro sí lleva a la página completa
    await expect(renglon(page, 0).locator('.indice__mas')).toHaveAttribute('href', '/como-trabajamos/');

    await renglon(page, 0).locator('summary').click();
    await expect(renglon(page, 0)).not.toHaveAttribute('open', '');
    expect(errores).toEqual([]);
  });

  test('solo un renglón abierto a la vez, y el que tocás queda en su lugar', async ({ page }) => {
    await irAlIndice(page);
    await renglon(page, 0).locator('summary').click();
    await page.waitForTimeout(1200);

    const resumen = renglon(page, 1).locator('summary');
    await resumen.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(500);
    // Se mide en el mismo toque, antes y después de que la página responda: un instante más
    // tarde ya empieza a bajar, a propósito, para mostrar lo que se abrió
    await resumen.evaluate((el) => {
      const lugar = () => el.getBoundingClientRect().top;
      window.addEventListener('click', () => (window.antesDelToque = lugar()), { capture: true, once: true });
      window.addEventListener('click', () => (window.saltoDelToque = lugar() - window.antesDelToque), { once: true });
    });
    await resumen.click();
    // Se cerró el de arriba, pero este no saltó
    expect(Math.abs(await page.evaluate(() => window.saltoDelToque))).toBeLessThan(2);
    await expect(renglon(page, 0)).not.toHaveAttribute('open', '');
    await expect(renglon(page, 1)).toHaveAttribute('open', '');
  });

  test('recorrido: tocar un paso, las flechas y reproducirlo', async ({ page }) => {
    await irAlIndice(page);
    await renglon(page, 0).locator('summary').click();

    // Se reproduce solo al abrirse
    await expect(page.locator('[data-recorrido-reproducir]')).toBeVisible();
    await expect(pasoActual(page)).toHaveAttribute('data-paso', '1', { timeout: 10_000 });

    await page.locator('.recorrido__parada').nth(3).click();
    await expect(pasoActual(page)).toHaveAttribute('data-paso', '3');
    await expect(page.locator('[data-recorrido-titulo]')).toHaveText('Construcción y pruebas');
    await expect(page.locator('[data-recorrido-reproducir]')).toContainText('Ver el recorrido');

    await page.keyboard.press('ArrowRight');
    await expect(pasoActual(page)).toHaveAttribute('data-paso', '4');
    await expect(page.locator('.recorrido__parada').nth(4)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(pasoActual(page)).toHaveAttribute('data-paso', '0');
    await expect(page.locator('[data-recorrido-titulo]')).toHaveText('Diagnóstico');
  });

  test('recorrido: el asterisco se arrastra hasta el último paso', async ({ page, isMobile }) => {
    test.skip(isMobile, 'el arrastre con el dedo usa los mismos eventos de puntero');
    await irAlIndice(page);
    await renglon(page, 0).locator('summary').click();
    await page.locator('.recorrido__parada').first().click(); // frena la reproducción
    await page.waitForTimeout(900);

    const viajero = await page.locator('.recorrido__viajero').boundingBox();
    const pista = await page.locator('[data-recorrido-pista]').boundingBox();
    await page.mouse.move(viajero.x + viajero.width / 2, viajero.y + viajero.height / 2);
    await page.mouse.down();
    await page.mouse.move(pista.x + pista.width * 0.6, viajero.y + viajero.height / 2, { steps: 6 });
    await expect(page.locator('.recorrido')).toHaveClass(/recorrido--arrastrando/);
    await page.mouse.move(pista.x + pista.width + 40, viajero.y + viajero.height / 2, { steps: 6 });
    await page.mouse.up();

    await expect(page.locator('.recorrido')).not.toHaveClass(/recorrido--arrastrando/);
    await expect(pasoActual(page)).toHaveAttribute('data-paso', '4');
    await expect(page.locator('[data-recorrido-titulo]')).toHaveText('Entrega y acompañamiento');
  });

  test('comparador: de "A mano" a "Automático" y cambio de tarea', async ({ page }, info) => {
    const { errores } = vigilar(page);
    await irAlIndice(page);
    await renglon(page, 1).locator('summary').click();
    await expect(page.locator('.comparador')).toBeVisible();

    // A mano: se marcan de a una
    await expect(page.locator('.comparador__fila--hecha')).toHaveCount(1, { timeout: 4000 });
    await expect(page.locator('[data-comparador-pendientes]')).toHaveText('Pendientes: 3');

    const interruptor = page.locator('[data-comparador-interruptor]');
    await interruptor.click();
    await expect(interruptor).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('[data-comparador-resultado]')).toHaveText(/^Automático/);
    // Automático: todas enseguida
    await expect(page.locator('.comparador__fila--hecha')).toHaveCount(4, { timeout: 2000 });
    await expect(page.locator('[data-comparador-pendientes]')).toHaveText('Pendientes: 0');
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-indice-comparador.png` });

    const stock = page.locator('[data-tarea="stock"]');
    await stock.click();
    await expect(stock).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-tarea="reservas"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-comparador-titulo]')).toHaveText('Stock');
    await expect(page.locator('.comparador__texto').first()).toHaveText('Descontar venta del Producto A');

    await interruptor.click();
    await expect(page.locator('[data-comparador-resultado]')).toHaveText(/^A mano/);
    expect(errores).toEqual([]);
  });

  test('con el teclado: Enter abre el renglón y Tab llega a la animación', async ({ page, isMobile }) => {
    test.skip(isMobile, 'teclado');
    await irAlIndice(page);
    await renglon(page, 0).locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(renglon(page, 0)).toHaveAttribute('open', '');
    await page.keyboard.press(tab(page));
    await expect(page.locator('.recorrido__parada').first()).toBeFocused();
  });

  test.describe('con movimiento reducido', () => {
    test.use({ reducedMotion: 'reduce' });

    test('se abre y se maneja igual, todo quieto', async ({ page }) => {
      const { errores } = vigilar(page);
      await irAlIndice(page);
      await renglon(page, 0).locator('summary').click();
      await expect(renglon(page, 0)).toHaveAttribute('open', '');
      await expect(page.locator('[data-recorrido-reproducir]')).toBeHidden();
      await page.waitForTimeout(2500);
      await expect(pasoActual(page), 'no avanza solo').toHaveAttribute('data-paso', '0');
      await page.locator('.recorrido__parada').nth(2).click();
      await expect(page.locator('[data-recorrido-titulo]')).toHaveText('Diseño');

      await renglon(page, 1).locator('summary').click();
      await expect(renglon(page, 1)).toHaveAttribute('open', '');
      await expect(page.locator('.comparador__fila--hecha'), 'a mano, quieto: nada marcado').toHaveCount(0);
      await page.locator('[data-comparador-interruptor]').click();
      await expect(page.locator('.comparador__fila--hecha'), 'automático, quieto: todo marcado').toHaveCount(4);
      expect(errores).toEqual([]);
    });
  });
});

test.describe('Tus datos, cuidados', () => {
  test('cada compromiso tiene su escena, y se mueve al llegar', async ({ page }, info) => {
    const { errores } = vigilar(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/con-movimiento/);
    const escenas = page.locator('.compromiso .escena');
    await expect(escenas).toHaveCount(3);
    for (const escena of await escenas.all()) await expect(escena).toHaveAttribute('aria-hidden', 'true');

    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => document.querySelector('[data-compromisos]').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(400);
    }
    // El mensaje sale a viajar y, al final de cada vuelta, queda un solo permiso encendido.
    // La escena se anima mientras se ve: se la centra (en el celular las tres van apiladas)
    // y se espera una vuelta entera (~4,5 s)
    await expect(page.locator('.escena--mensaje')).toHaveClass(/escena--viva/);
    await page.evaluate(() => document.querySelector('.escena--mensaje').scrollIntoView({ block: 'center' }));
    await expect(page.locator('.mensaje__sobre--ida')).toHaveCSS('opacity', '1', { timeout: 6000 });
    await page.evaluate(() => document.querySelector('.escena--acceso').scrollIntoView({ block: 'center' }));
    await expect(page.locator('.permiso--activo')).toHaveCount(1, { timeout: 6000 });
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-seguridad-escenas.png` });
    expect(errores).toEqual([]);
  });

  test('con movimiento reducido, cada escena muestra su estado final', async ({ browser }) => {
    const contexto = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await contexto.newPage();
    await page.goto('/');
    await page.locator('[data-compromisos]').scrollIntoViewIfNeeded();
    await expect(page.locator('.permiso--activo')).toHaveCount(1);
    await expect(page.locator('.escena--mensaje')).not.toHaveClass(/escena--viva/);
    await expect(page.locator('.galleta__tachado')).toBeVisible();
    await expect(page.locator('.mensaje__sobre--ida')).toHaveCSS('opacity', '1');
    await contexto.close();
  });
});

test.describe('cursor con el asterisco', () => {
  test('con mouse: sigue al mouse, se abre sobre lo que se toca y deja el de siempre en los campos', async ({ page, isMobile }) => {
    test.skip(isMobile, 'solo con mouse');
    const { errores } = vigilar(page);
    await page.goto('/contacto/');
    await expect(page.locator('html')).toHaveClass(/con-movimiento/);
    const halo = page.locator('.cursor-halo');
    await expect(halo).toHaveCount(1, { timeout: 5000 });
    // El cursor del sistema sigue hasta que el propio aparece, con el primer movimiento
    await expect(page.locator('html')).not.toHaveClass(/con-cursor/);

    await page.mouse.move(200, 300);
    await page.mouse.move(400, 320, { steps: 5 });
    await expect(page.locator('html')).toHaveClass(/con-cursor/);
    await expect(halo).toHaveAttribute('aria-hidden', 'true');
    await expect(halo).toHaveCSS('opacity', '1');
    await expect(page.locator('.cursor-punto')).toHaveCSS('pointer-events', 'none');
    // El cursor del sistema se esconde
    expect(await page.evaluate(() => getComputedStyle(document.body).cursor)).toBe('none');

    // Sobre un botón se agranda
    const boton = page.locator('.nav .boton');
    await boton.hover();
    await page.waitForTimeout(800);
    const escala = await halo.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
    expect(escala).toBeGreaterThan(1.2);

    // Sobre un campo de texto vuelve el cursor de siempre
    const campo = page.locator('#nombre');
    await campo.hover();
    await page.waitForTimeout(500);
    await expect(halo).toHaveCSS('opacity', '0');
    await expect(campo).toHaveCSS('cursor', 'text');
    expect(errores).toEqual([]);
  });

  test('en el celular no hay cursor propio', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'solo en el celular');
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/con-movimiento/);
    await page.waitForTimeout(800);
    await expect(page.locator('.cursor-halo')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveClass(/con-cursor/);
  });

  test('con movimiento reducido no hay cursor propio', async ({ browser }) => {
    const contexto = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await contexto.newPage();
    await page.goto('/');
    await page.mouse.move(300, 300);
    await page.waitForTimeout(800);
    await expect(page.locator('.cursor-halo')).toHaveCount(0);
    await contexto.close();
  });
});
