import { expect } from '@playwright/test';

// Las capturas quedan en capturas/ (no se suben al repo) para revisarlas a ojo.
export const CAPTURAS = 'capturas';

// Las páginas del sitio: dirección, nombre corto (para las capturas) y su título (h1).
// sinIndice: no van a los buscadores (ni mapa del sitio, ni canonical, ni datos estructurados).
// La agenda (/revision/ y /reunion/) acá se ve sin link firmado; con datos la prueba agenda.spec.js.
export const PAGINAS = [
  { ruta: '/', nombre: 'inicio', titulo: /Automatizamos las tareas repetitivas/ },
  { ruta: '/como-trabajamos/', nombre: 'como-trabajamos', titulo: /Así\s*trabajamos/ },
  { ruta: '/que-automatizamos/', nombre: 'que-automatizamos', titulo: /Qué\s*automatizamos/ },
  { ruta: '/que-automatizamos/reservas-y-turnos/', nombre: 'reservas-y-turnos', titulo: /Reservas\s*y\s*turnos\s*automáticos/ },
  { ruta: '/que-automatizamos/reportes-automaticos/', nombre: 'reportes-automaticos', titulo: /Reportes\s*automáticos/ },
  { ruta: '/que-automatizamos/mails-y-mensajes/', nombre: 'mails-y-mensajes', titulo: /Mails\s*y\s*mensajes\s*automáticos/ },
  { ruta: '/que-automatizamos/planillas-y-stock/', nombre: 'planillas-y-stock', titulo: /Planillas\s*y\s*stock\s*automáticos/ },
  { ruta: '/nosotros/', nombre: 'nosotros', titulo: /Quiénes\s*somos/ },
  { ruta: '/contacto/', nombre: 'contacto', titulo: /Contanos\s*qué\s*te\s*frena/ },
  { ruta: '/404.html', nombre: '404', titulo: /Esta página no existe/, sinIndice: true },
  { ruta: '/revision/', nombre: 'revision', titulo: /Confirmar\s*revisión/, sinIndice: true },
  { ruta: '/reunion/', nombre: 'reunion', titulo: /Tu\s*demo/, sinIndice: true },
];

/** Junta errores de consola/página (incluidas violaciones de CSP) y pedidos a otros dominios. */
export function vigilar(page) {
  const errores = [];
  const externos = [];
  // En Safari (WebKit), cada captura de Playwright mete un estilo para esconder el cursor
  // de texto, y la CSP del sitio lo bloquea: ese aviso es de la prueba, no del sitio.
  // Chrome aplica la misma CSP, así que un estilo bloqueado de verdad se sigue detectando.
  const esSafari = page.context().browser()?.browserType().name() === 'webkit';
  const deLaCaptura = (texto) => esSafari && texto.startsWith('Refused to apply a stylesheet');
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !deLaCaptura(msg.text())) errores.push(msg.text());
  });
  page.on('pageerror', (err) => errores.push(err.message));
  page.on('request', (req) => {
    const url = new URL(req.url());
    const esHttp = url.protocol.startsWith('http');
    if (esHttp && !['localhost', '127.0.0.1'].includes(url.hostname)) externos.push(req.url());
  });
  return { errores, externos };
}

/**
 * Espera a que terminen las animaciones CSS de entrada (hero y navegación). Las que van
 * atadas al scroll (el acople de "Del caos al nexo") no cuentan: nunca terminan solas.
 */
export async function esperarEntrada(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.timeline === document.timeline && a.effect?.getComputedTiming().iterations !== Infinity)
      .every((a) => a.playState === 'finished'),
  );
}

/**
 * Baja por toda la página de a poco, como una persona, para que se disparen
 * todas las animaciones de entrada. Termina abajo de todo.
 */
export async function recorrer(page) {
  await page.evaluate(() => document.fonts.ready);
  const paso = await page.evaluate(() => Math.round(window.innerHeight * 0.5));
  // El alto se mide en cada paso: las secciones cambian de alto al dibujarse
  for (let y = 0; y <= (await page.evaluate(() => document.documentElement.scrollHeight)); y += paso) {
    await page.evaluate((destino) => window.scrollTo(0, destino), y);
    await page.waitForTimeout(90);
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(1600); // que terminen las últimas entradas
}

/** Sin scroll horizontal: nada se sale de la pantalla. */
export async function sinDesborde(page) {
  const { ancho, contenido } = await page.evaluate(() => ({
    ancho: window.innerWidth,
    contenido: document.documentElement.scrollWidth,
  }));
  expect(contenido, 'hay contenido que se sale de la pantalla').toBeLessThanOrEqual(ancho);
}

/**
 * Baja de a poco (como una persona) hasta que el elemento asoma por abajo de la pantalla.
 * Un salto de golpe no sirve para probar entradas: las secciones de arriba cambian de alto
 * al dibujarse y, sobre todo en Safari, el destino puede quedar ya a la vista antes de
 * que la sección se arme (y lo que ya se ve no se anima).
 */
export async function acercarse(page, locator, hasta = 0.95) {
  for (let i = 0; i < 80; i++) {
    const top = await locator.evaluate((el) => el.getBoundingClientRect().top);
    const alto = await page.evaluate(() => window.innerHeight);
    if (top < alto * hasta) return;
    await page.evaluate((paso) => window.scrollBy(0, paso), Math.min(alto * 0.4, top - alto * (hasta - 0.05)));
    await page.waitForTimeout(90);
  }
}

/** La tecla para recorrer con el teclado: en Safari, Tab solo pasa por los campos; los links van con Option+Tab. */
export const tab = (page) => (page.context().browser()?.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab');
