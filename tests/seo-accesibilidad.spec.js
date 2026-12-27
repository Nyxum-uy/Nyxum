import { test, expect } from '@playwright/test';
import { CAPTURAS, PAGINAS, tab } from './utilidades.js';

const meta = (page, selector) => page.locator(selector).getAttribute('content');

test('buscadores y vista previa al compartir: título, descripción, canonical y Open Graph', async ({ page, request }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Automatización de procesos para empresas en Uruguay · Nyxum*');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-UY');

  expect((await meta(page, 'meta[name="description"]')).length).toBeGreaterThan(70);

  // Las direcciones van completas (las redes no entienden rutas relativas)
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(canonical).toMatch(/^https?:\/\/[^/]+\/$/);
  expect(await meta(page, 'meta[property="og:url"]')).toBe(canonical);
  expect(await meta(page, 'meta[property="og:title"]')).toContain('Nyxum*');
  expect(await meta(page, 'meta[name="twitter:card"]')).toBe('summary_large_image');

  // La imagen existe, es liviana (WhatsApp no muestra las muy pesadas) y mide 1200 × 630
  const imagen = await meta(page, 'meta[property="og:image"]');
  expect(imagen).toMatch(/^https?:\/\/.+\/og-nyxum\.jpg$/);
  const respuesta = await request.get(new URL(imagen).pathname);
  expect(respuesta.ok()).toBe(true);
  expect(respuesta.headers()['content-type']).toContain('image/jpeg');
  expect((await respuesta.body()).length).toBeLessThan(300_000);
  expect(await meta(page, 'meta[property="og:image:width"]')).toBe('1200');

  // Ícono para guardar el sitio en el celular
  const icono = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect((await request.get(icono)).ok()).toBe(true);

  // Datos estructurados: JSON válido, con el nombre, el logo y el mail de contacto
  const datos = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  const empresa = datos['@graph'].find((nodo) => nodo['@type'] === 'ProfessionalService');
  expect(empresa.name).toBe('Nyxum');
  expect(empresa.email).toBe('somosnyxum.uy@gmail.com');
  expect(empresa.url).toBe(canonical);
  expect((await request.get(new URL(empresa.logo.url).pathname)).ok()).toBe(true);
});

test('datos estructurados: JSON válido en cada página y las preguntas iguales a las que se ven', async ({ page }) => {
  for (const { ruta } of PAGINAS.filter((p) => !p.sinIndice)) {
    await page.goto(ruta);
    const bloques = await page.locator('script[type="application/ld+json"]').allTextContents();
    const datos = bloques.map((texto) => JSON.parse(texto));
    const nodos = datos.flatMap((d) => d['@graph'] ?? [d]);

    // La empresa va en todas las páginas
    expect(nodos.some((n) => n['@type'] === 'ProfessionalService'), `${ruta} sin datos de la empresa`).toBe(true);
    // Ninguna dirección quedó sin completar
    expect(bloques.join(''), `${ruta}: __SITIO__ sin reemplazar`).not.toContain('__SITIO__');

    // Si declara preguntas frecuentes, son las mismas que se ven en la página
    const faq = nodos.find((n) => n['@type'] === 'FAQPage');
    if (faq) {
      const visibles = await page.locator('.pregunta__titulo').allTextContents();
      expect(faq.mainEntity.map((q) => q.name), `${ruta}: preguntas distintas`).toEqual(visibles.map((t) => t.trim()));
    }
  }
});

test('cada página tiene su propio título, descripción y dirección', async ({ page }) => {
  const titulos = new Set();
  const descripciones = new Set();
  for (const { ruta, sinIndice } of PAGINAS) {
    await page.goto(ruta);
    const titulo = await page.title();
    const descripcion = await meta(page, 'meta[name="description"]');
    expect(titulo, `${ruta} sin título`).toContain('Nyxum*');
    expect(descripcion?.length, `${ruta} sin descripción`).toBeGreaterThan(50);
    titulos.add(titulo);
    descripciones.add(descripcion);

    if (sinIndice) {
      // La 404 y la agenda no se indexan ni tienen dirección para compartir
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
      continue;
    }
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(new URL(canonical).pathname, `canonical de ${ruta}`).toBe(ruta);
    expect(await meta(page, 'meta[property="og:url"]')).toBe(canonical);
    expect(await meta(page, 'meta[property="og:image"]')).toMatch(/^https?:\/\/.+\/og-nyxum\.jpg$/);
  }
  expect(titulos.size, 'títulos repetidos').toBe(PAGINAS.length);
  expect(descripciones.size, 'descripciones repetidas').toBe(PAGINAS.length);
});

test('en cada página, un solo h1 y los títulos sin saltar niveles', async ({ page }) => {
  for (const { ruta } of PAGINAS) {
    await page.goto(ruta);
    const niveles = await page.locator('h1, h2, h3, h4').evaluateAll((titulos) => titulos.map((t) => Number(t.tagName[1])));
    expect(niveles.filter((n) => n === 1), `${ruta}: cantidad de h1`).toHaveLength(1);
    niveles.forEach((nivel, i) => {
      if (i > 0) expect(nivel - niveles[i - 1], `${ruta}: título ${i} salta de h${niveles[i - 1]} a h${nivel}`).toBeLessThanOrEqual(1);
    });
  }
});

test('con teclado, lo primero es "Saltar al contenido" y lleva al contenido', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, 'en el celular no hay teclado');
  for (const ruta of ['/', '/contacto/']) {
    await page.goto(ruta);
    await page.keyboard.press(tab(page));
    const saltar = page.getByRole('link', { name: 'Saltar al contenido' });
    await expect(saltar).toBeFocused();
    await expect(saltar).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('#contenido')).toBeFocused({ timeout: 3000 });
  }
});

test('las preguntas frecuentes se abren con teclado', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, 'en el celular no hay teclado');
  await page.goto('/como-trabajamos/');
  const pregunta = page.locator('details.pregunta').nth(1);
  await pregunta.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(pregunta).toHaveAttribute('open', '');
  await expect(pregunta.locator('.pregunta__respuesta')).toBeVisible();
});

test.describe('con alto contraste (colores forzados)', () => {
  test.use({ colorScheme: 'dark', forcedColors: 'active' });

  test('los íconos y el asterisco del logo se siguen viendo', async ({ page, browserName }, info) => {
    test.skip(browserName === 'webkit', 'Safari no tiene modo de colores forzados (es de Windows)');
    await page.goto('/');
    const ajuste = await page.locator('.nav__logo .asterisco-icono').evaluate((el) => getComputedStyle(el).forcedColorAdjust);
    expect(ajuste).toBe('none');
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-alto-contraste.png` });
  });
});
