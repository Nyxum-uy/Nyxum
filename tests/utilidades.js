import { expect } from '@playwright/test';

// Las capturas quedan en capturas/ (no se suben al repo) para revisarlas a ojo.
export const CAPTURAS = 'capturas';

/** Junta errores de consola/página (incluidas violaciones de CSP) y pedidos a otros dominios. */
export function vigilar(page) {
  const errores = [];
  const externos = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errores.push(msg.text());
  });
  page.on('pageerror', (err) => errores.push(err.message));
  page.on('request', (req) => {
    const url = new URL(req.url());
    const esHttp = url.protocol.startsWith('http');
    if (esHttp && !['localhost', '127.0.0.1'].includes(url.hostname)) externos.push(req.url());
  });
  return { errores, externos };
}

/** Sin scroll horizontal: nada se sale de la pantalla. */
export async function sinDesborde(page) {
  const { ancho, contenido } = await page.evaluate(() => ({
    ancho: window.innerWidth,
    contenido: document.documentElement.scrollWidth,
  }));
  expect(contenido, 'hay contenido que se sale de la pantalla').toBeLessThanOrEqual(ancho);
}
