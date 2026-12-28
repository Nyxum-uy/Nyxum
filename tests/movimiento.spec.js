import { test, expect } from '@playwright/test';
import { vigilar, recorrer, acercarse, CAPTURAS, PAGINAS } from './utilidades.js';

/** Textos que quedaron transparentes o desenfocados (una entrada que no terminó). */
const escondidos = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main h1, main h2, main h3, main p, main li, .palabra, [data-revelar]')]
      // "Hoy: …" del caos se apaga a propósito cuando aparece "Con Nyxum: …"; las
      // etapas del proceso que no estás leyendo quedan atenuadas a propósito
      .filter((el) => !el.closest('[hidden], .mini, .solo-lectores, .trampa, .caos--animado .caos__antes, .proceso--animado .etapa, .cinta, details:not([open])'))
      .filter((el) => {
        const estilo = getComputedStyle(el);
        return estilo.opacity !== '1' || (estilo.filter !== 'none' && estilo.filter !== 'blur(0px)');
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}: "${el.textContent.trim().slice(0, 40)}"`),
  );

for (const { ruta, nombre } of PAGINAS) {
  test(`${nombre}: el movimiento se activa y, al recorrerla, ningún texto queda escondido`, async ({ page }) => {
    const { errores } = vigilar(page);
    await page.goto(ruta);

    // Lenis (scroll suave) y GSAP cargados
    await expect(page.locator('html')).toHaveClass(/con-movimiento/);
    await expect(page.locator('html')).toHaveClass(/lenis/);

    await recorrer(page);
    expect(await escondidos(page), 'textos que quedaron escondidos').toEqual([]);
    expect(errores, 'errores en la consola').toEqual([]);
  });
}

test('los títulos se dividen en palabras sin perder su texto para lectores de pantalla', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  const titulo = page.locator('#demo-titulo');
  // Cada sección se arma recién cuando se acerca a la pantalla (y lo que ya se ve en ese
  // momento no se vuelve a esconder): se baja como una persona, primero hasta que el
  // título está cerca y después hasta verlo
  await expect(titulo.locator('.palabra')).toHaveCount(0);
  await acercarse(page, titulo);
  await page.waitForTimeout(400);
  await titulo.scrollIntoViewIfNeeded();
  await expect(titulo.locator('.palabra').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Una demo con tu problema, en 48 horas.' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Automatizamos las tareas repetitivas que le sacan horas a tu empresa.');
  // El logotipo, con sus letras separadas para la entrada, se lee "Nyxum" de corrido
  await expect(page.locator('.hero__titulo .wordmark')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.hero__titulo .solo-lectores')).toHaveText('Nyxum');
});

test('la demo en 48 horas: el reloj y la línea avanzan con el scroll', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  const tramo = page.locator('[data-tramo]');
  const horas = tramo.locator('[data-tramo-horas]');
  await acercarse(page, tramo);
  await expect(tramo).toHaveClass(/tramo--animado/);

  // Con el tramo apenas asomando abajo, el reloj marca pocas horas
  const top = await tramo.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const alto = await page.evaluate(() => window.innerHeight);
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(top - alto * 0.8));
  await page.waitForTimeout(1200);
  const alPrincipio = Number(await horas.textContent());
  expect(alPrincipio).toBeLessThan(24);

  // Más abajo llega a 48 y se enciende el final (termina cuando el pie del tramo pasa el
  // 45 % de la pantalla: en el celular el tramo es más alto que en la compu)
  // Se baja de a poco, como una persona (un salto de golpe deja posiciones viejas)
  for (let i = 0; i < 40; i++) {
    const pie = await tramo.evaluate((el) => el.getBoundingClientRect().bottom / window.innerHeight);
    if (pie < 0.3) break;
    await page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.05));
    await page.waitForTimeout(120);
  }
  await expect(horas).toHaveText('48', { timeout: 4000 });
  await expect(tramo).toHaveClass(/tramo--listo/);
  await tramo.screenshot({ path: `${CAPTURAS}/${info.project.name}-demo-48h.png` });
});

test('cómo trabajamos: cada etapa se enciende al llegar a ella', async ({ page }) => {
  await page.goto('/como-trabajamos/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  const lista = page.locator('[data-proceso]');
  // Se arma recién cuando la sección se acerca (en el celular queda más abajo)
  await lista.scrollIntoViewIfNeeded();
  await expect(lista).toHaveClass(/proceso--animado/);
  const etapas = lista.locator('.etapa');
  await expect(etapas).toHaveCount(5);

  await etapas.nth(0).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.2));
  await page.waitForTimeout(800);
  await expect(etapas.nth(0)).toHaveClass(/etapa--activa/);
  await expect(etapas.nth(4)).not.toHaveClass(/etapa--activa/);

  await page.evaluate(() => window.scrollTo(0, document.querySelector('[data-proceso]').getBoundingClientRect().bottom + window.scrollY));
  await page.waitForTimeout(1000);
  for (let i = 0; i < 5; i++) await expect(etapas.nth(i)).toHaveClass(/etapa--activa/);
});

test('qué automatizamos: la cinta se puede pausar y las mini-interfaces se animan solas', async ({ page }, info) => {
  await page.goto('/que-automatizamos/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);

  // Cinta: el botón la pausa y la vuelve a poner en marcha (WCAG 2.2.2)
  const boton = page.locator('[data-cinta-control]');
  await expect(boton).toBeVisible();
  await expect(boton).toHaveAttribute('aria-pressed', 'false');
  await boton.click();
  await expect(boton).toHaveAttribute('aria-pressed', 'true');
  await expect(boton).toContainText('Seguir la cinta');
  const posicion = () => page.locator('.cinta__fila').first().evaluate((el) => getComputedStyle(el.firstElementChild).transform);
  const quieta = await posicion();
  await page.waitForTimeout(600);
  expect(await posicion(), 'la cinta no se mueve en pausa').toBe(quieta);
  await boton.click();
  await expect(boton).toHaveAttribute('aria-pressed', 'false');
  await expect(boton).toContainText('Pausar la cinta');

  // Mini-interfaces
  const celda = page.locator('.celda--reportes');
  await celda.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const antes = await celda.locator('.barras span').last().evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(900);
  const despues = await celda.locator('.barras span').last().evaluate((el) => getComputedStyle(el).transform);
  expect(despues, 'las barras crecen').not.toBe(antes);
  await celda.screenshot({ path: `${CAPTURAS}/${info.project.name}-mini-interfaces.png` });
});

test('del caos al nexo: la sección se fija y los círculos forman el asterisco', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  await expect(page.locator('.caos')).toHaveClass(/caos--animado/);

  // Dónde empieza el tramo fijado y cuánto dura. La fija el navegador (position: sticky): con el
  // "pin" de ScrollTrigger se notaba un saltito al llegar
  const { inicio, largo } = await page.evaluate(() => {
    const seccion = document.querySelector('.caos');
    const fijo = seccion.querySelector('.caos__grid');
    if (getComputedStyle(fijo).position !== 'sticky') return { inicio: 0, largo: 0 };
    return { inicio: seccion.getBoundingClientRect().top + window.scrollY, largo: seccion.offsetHeight - fijo.offsetHeight };
  });
  expect(largo, 'la sección queda fijada un tramo').toBeGreaterThan(400);

  const opacidad = (selector) => page.locator(selector).evaluate((el) => Number(getComputedStyle(el).opacity));
  const ir = async (progreso, nombre) => {
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(inicio + largo * progreso));
    await page.waitForTimeout(1500); // el scrub alcanza la posición
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-caos-${nombre}.png` });
  };

  await ir(0, '1-inicio');
  expect(await opacidad('.caos__circulo--1')).toBe(1);
  expect(await opacidad('.caos__despues .caos__frase')).toBe(0);

  await ir(0.35, '2-convergen');
  await ir(0.6, '3-brazos');
  await ir(1, '4-asterisco');
  expect(await opacidad('.caos__circulo--1')).toBe(0);
  expect(await opacidad('.caos__antes .caos__frase')).toBe(0);
  expect(await opacidad('.caos__despues .caos__frase')).toBe(1);
  expect(await opacidad('.caos__tinte')).toBe(1);
});

test('del caos al nexo: al fijarse frena de a poco, sin saltos', async ({ page, isMobile }) => {
  test.skip(isMobile, 'en el celular lo fija el navegador, sin el acople de asterisco-scroll.js');
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/con-movimiento/);
  await page.waitForTimeout(500);
  const lugares = await page.evaluate(async () => {
    const seccion = document.querySelector('.caos');
    const frase = seccion.querySelector('.caos__escena');
    const inicio = seccion.getBoundingClientRect().top + window.scrollY;
    const cuadro = () => new Promise((listo) => requestAnimationFrame(() => requestAnimationFrame(listo)));
    const salida = [];
    // De a 20 px, desde media pantalla antes de fijarse hasta media pantalla después
    for (let y = -window.innerHeight / 2; y <= window.innerHeight / 2; y += 20) {
      window.scrollTo(0, inicio + y);
      await cuadro();
      salida.push(frase.getBoundingClientRect().top);
    }
    return salida;
  });
  const avances = lugares.slice(1).map((lugar, i) => lugares[i] - lugar);
  expect(avances[0], 'lejos, sube a la par del scroll').toBeCloseTo(20, 0);
  expect(avances.at(-1), 'fija, queda quieta').toBeCloseTo(0, 0);
  // En el medio, cada paso avanza apenas menos que el anterior: ni se adelanta, ni retrocede, ni salta
  for (const [i, avance] of avances.entries()) {
    expect(avance).toBeGreaterThan(-0.6);
    if (i) expect(Math.abs(avance - avances[i - 1])).toBeLessThan(2.5);
  }
});

test.describe('con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('no se descarga GSAP ni Lenis y el scroll es el normal, en ninguna página', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    for (const { ruta } of PAGINAS) {
      await page.goto(ruta);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('html')).not.toHaveClass(/lenis/);
    }
    expect(pedidos.filter((url) => /movimiento/.test(url))).toEqual([]);
  });
});
