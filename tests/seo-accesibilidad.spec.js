import { test, expect } from '@playwright/test';
import { CAPTURAS } from './utilidades.js';

test('buscadores y vista previa al compartir: título, descripción, canonical y Open Graph', async ({ page, request }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Nexus* · Lo repetitivo, resuelto.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-UY');

  const meta = (selector) => page.locator(selector).getAttribute('content');
  expect((await meta('meta[name="description"]')).length).toBeGreaterThan(70);

  // Las direcciones van completas (las redes no entienden rutas relativas)
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(canonical).toMatch(/^https?:\/\/[^/]+\/$/);
  expect(await meta('meta[property="og:url"]')).toBe(canonical);
  expect(await meta('meta[property="og:title"]')).toContain('Nexus*');
  expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');

  // La imagen existe, es liviana (WhatsApp no muestra las muy pesadas) y mide 1200 × 630
  const imagen = await meta('meta[property="og:image"]');
  expect(imagen).toMatch(/^https?:\/\/.+\/og-nexus\.jpg$/);
  const respuesta = await request.get(new URL(imagen).pathname);
  expect(respuesta.ok()).toBe(true);
  expect(respuesta.headers()['content-type']).toContain('image/jpeg');
  expect((await respuesta.body()).length).toBeLessThan(300_000);
  expect(await meta('meta[property="og:image:width"]')).toBe('1200');

  // Ícono para guardar el sitio en el celular
  const icono = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect((await request.get(icono)).ok()).toBe(true);

  // Datos estructurados: JSON válido, con el nombre y el mail de contacto
  const datos = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(datos.name).toBe('Nexus');
  expect(datos.email).toBe('somosnexus.uy@gmail.com');
  expect(datos.url).toBe(canonical);
});

test('un solo h1 y los títulos sin saltar niveles', async ({ page }) => {
  await page.goto('/');
  const niveles = await page.locator('h1, h2, h3, h4').evaluateAll((titulos) => titulos.map((t) => Number(t.tagName[1])));
  expect(niveles.filter((n) => n === 1)).toHaveLength(1);
  niveles.forEach((nivel, i) => {
    if (i > 0) expect(nivel - niveles[i - 1], `título ${i} salta de h${niveles[i - 1]} a h${nivel}`).toBeLessThanOrEqual(1);
  });
});

test('con teclado, lo primero es "Saltar al contenido" y lleva al contenido', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'en el celular no hay teclado');
  await page.goto('/');
  await page.keyboard.press('Tab');
  const saltar = page.getByRole('link', { name: 'Saltar al contenido' });
  await expect(saltar).toBeFocused();
  await expect(saltar).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#contenido')).toBeFocused({ timeout: 3000 });
});

test.describe('con alto contraste (colores forzados)', () => {
  test.use({ colorScheme: 'dark', forcedColors: 'active' });

  test('los íconos y el asterisco del logo se siguen viendo', async ({ page }, info) => {
    await page.goto('/');
    const ajuste = await page.locator('.nav__logo .asterisco-icono').evaluate((el) => getComputedStyle(el).forcedColorAdjust);
    expect(ajuste).toBe('none');
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-alto-contraste.png` });
  });
});
