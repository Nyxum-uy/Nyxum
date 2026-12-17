import { test, expect } from '@playwright/test';
import { esperarEntrada, PAGINAS } from './utilidades.js';

const SECCIONES_NAV = [
  ['Cómo trabajamos', '/como-trabajamos/', 'Así trabajamos'],
  ['Qué automatizamos', '/que-automatizamos/', 'Qué automatizamos'],
  ['Contacto', '/contacto/', 'Contanos qué te frena'],
];

test('en ninguna página hay anclas (#) sin destino ni links internos rotos', async ({ page, request }) => {
  const revisados = new Set();
  for (const { ruta } of PAGINAS) {
    await page.goto(ruta);
    const { rotas, hrefs } = await page.evaluate(() => ({
      rotas: [...document.querySelectorAll('a[href^="#"]')]
        .map((a) => a.getAttribute('href'))
        .filter((href) => !document.getElementById(decodeURIComponent(href.slice(1)))),
      hrefs: [...document.querySelectorAll('a[href]:not([href^="#"])')].map((a) => a.getAttribute('href')),
    }));
    expect(rotas, `anclas sin destino en ${ruta}`).toEqual([]);

    for (const href of new Set(hrefs)) {
      if (revisados.has(href)) continue;
      revisados.add(href);
      if (href.startsWith('mailto:')) {
        expect(href).toBe('mailto:somosnexus.uy@gmail.com');
      } else if (href.startsWith('https://')) {
        // No salimos a internet en las pruebas: solo se revisa que sea uno de los conocidos
        // (Instagram de Nyxum y, en la política de privacidad, la URCDP)
        expect([
          'https://www.instagram.com/nexus_uru/',
          'https://www.gub.uy/unidad-reguladora-control-datos-personales/',
        ]).toContain(href);
      } else {
        const [camino, ancla] = href.split('#');
        expect((await request.get(camino)).status(), `link roto: ${href} (en ${ruta})`).toBe(200);
        if (ancla) {
          const pagina = await page.context().newPage();
          await pagina.goto(href);
          expect(await pagina.evaluate((id) => !!document.getElementById(id), ancla), `ancla rota: ${href}`).toBe(true);
          await pagina.close();
        }
      }
    }
  }
});

test('la navegación marca la página en la que estás', async ({ page }) => {
  for (const [texto, ruta] of SECCIONES_NAV) {
    await page.goto(ruta);
    // En el celular la lista está dentro del menú cerrado: se busca igual
    const link = page.locator('#nav-links a', { hasText: texto });
    await expect(link).toHaveAttribute('aria-current', 'page');
    // Solo una página marcada en la lista
    await expect(page.locator('#nav-links [aria-current="page"]')).toHaveCount(1);
  }
  await page.goto('/');
  await expect(page.locator('#nav-links [aria-current="page"]')).toHaveCount(0);
});

test.describe('desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'solo en desktop');

  test('cada link de la navegación lleva a su página', async ({ page }) => {
    await page.goto('/');
    for (const [texto, ruta, titulo] of SECCIONES_NAV) {
      await page.locator('#nav-links').getByRole('link', { name: texto }).click();
      await expect(page).toHaveURL(new RegExp(`${ruta}$`));
      await expect(page.locator('h1')).toContainText(titulo);
    }
    // El logo vuelve al inicio
    await page.locator('.nav__logo').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('h1')).toContainText('Automatizamos las tareas repetitivas');
  });

  test('el botón "Hablemos" lleva a la página de contacto, con el formulario', async ({ page }) => {
    await page.goto('/como-trabajamos/');
    await page.locator('.nav').getByRole('link', { name: 'Hablemos' }).click();
    await expect(page).toHaveURL(/\/contacto\/$/);
    await expect(page.locator('form[name="contacto"]')).toBeVisible();
  });

  test('el link a la página en la que ya estás sube hasta arriba sin recargar', async ({ page }) => {
    await page.goto('/como-trabajamos/');
    await esperarEntrada(page);
    await page.evaluate(() => window.scrollTo(0, 1500));
    await page.waitForTimeout(400);
    await page.evaluate(() => (window.__sinRecargar = true));
    await page.locator('#nav-links').getByRole('link', { name: 'Cómo trabajamos' }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 4000 }).toBeLessThan(5);
    expect(await page.evaluate(() => window.__sinRecargar)).toBe(true);
  });
});

test.describe('mobile', () => {
  test.skip(({ isMobile }) => !isMobile, 'solo en mobile');

  test('el menú abre, lleva a la página y se cierra', async ({ page }, info) => {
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
    await expect(page).toHaveURL(/\/que-automatizamos\/$/);
    await expect(page.locator('h1')).toContainText('Qué automatizamos');
    await expect(page.locator('#nav-links')).toBeHidden();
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
