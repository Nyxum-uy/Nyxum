import { test, expect } from '@playwright/test';
import { esperarEntrada } from './utilidades.js';

test('todas las anclas internas (#) apuntan a algo que existe', async ({ page }) => {
  await page.goto('/');
  const rotas = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="#"]')]
      .map((a) => a.getAttribute('href'))
      .filter((href) => !document.getElementById(href.slice(1))),
  );
  expect(rotas, 'anclas sin destino').toEqual([]);
});

test('los links a otras páginas y mails están bien formados', async ({ page, request }) => {
  await page.goto('/');
  const hrefs = await page.evaluate(() =>
    [...document.querySelectorAll('a[href]:not([href^="#"])')].map((a) => a.getAttribute('href')),
  );
  for (const href of new Set(hrefs)) {
    if (href.startsWith('mailto:')) {
      expect(href).toBe('mailto:somosnexus.uy@gmail.com');
    } else if (href.startsWith('https://')) {
      // No salimos a internet en las pruebas: solo se revisa la forma.
      expect(href).toMatch(/^https:\/\/www\.instagram\.com\/nexus_uru\/$/);
    } else {
      expect((await request.get(href)).status(), `link roto: ${href}`).toBe(200);
    }
  }
});

test.describe('desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'solo en desktop');

  test('los links de la navegación llevan a su sección', async ({ page }) => {
    await page.goto('/');
    for (const [texto, id] of [
      ['Cómo trabajamos', 'como-trabajamos'],
      ['Qué automatizamos', 'que-automatizamos'],
      ['Contacto', 'contacto'],
    ]) {
      await page.locator('.nav__links').getByRole('link', { name: texto }).click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      await expect(page.locator(`#${id}`)).toBeInViewport();
    }
  });

  test('el botón "Hablemos" lleva al formulario', async ({ page }) => {
    await page.goto('/');
    await page.locator('.nav').getByRole('link', { name: 'Hablemos' }).click();
    await expect(page.locator('#contacto')).toBeInViewport();
  });
});

test.describe('mobile', () => {
  test.skip(({ isMobile }) => !isMobile, 'solo en mobile');

  test('el menú abre, lleva a la sección y se cierra', async ({ page }, info) => {
    await page.goto('/');
    await esperarEntrada(page);
    const boton = page.getByRole('button', { name: 'Menú' });
    const links = page.locator('#nav-links');

    await expect(links).toBeHidden();
    await boton.click();
    await expect(boton).toHaveAttribute('aria-expanded', 'true');
    await expect(links).toBeVisible();
    await page.waitForTimeout(700); // que termine de abrirse
    await page.screenshot({ path: `capturas/${info.project.name}-menu-abierto.png` });

    await links.getByRole('link', { name: 'Qué automatizamos' }).click();
    await expect(links).toBeHidden();
    await expect(page.locator('#que-automatizamos')).toBeInViewport();
  });

  test('Escape cierra el menú y devuelve el foco al botón', async ({ page }) => {
    await page.goto('/');
    const boton = page.getByRole('button', { name: 'Menú' });
    await boton.click();
    await expect(page.locator('#nav-links')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#nav-links')).toBeHidden();
    await expect(page.locator('[data-nav-boton]')).toBeFocused();
  });
});
