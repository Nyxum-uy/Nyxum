import { defineConfig, devices } from '@playwright/test';

const PUERTO = 4173;
// GitHub Pages: el mismo sitio armado para vivir en la carpeta /Nyxum/ (como lo arma el
// workflow de .github/workflows/github-pages.yml), en otro puerto y otra carpeta
const PUERTO_PAGES = 4174;
const CARPETA_PAGES = 'dist-pruebas-pages';
const BASE_PAGES = '/Nyxum/';

// Las pruebas arman el sitio en su propia carpeta: así no chocan con `npm run go-live`,
// que va rearmando dist/ mientras está abierto.
const CARPETA = 'dist-pruebas';

// Compu: los tres motores que usa la gente en Windows y en Mac.
//   Chromium = Chrome y Edge (Windows y Mac) · WebKit = Safari (Mac) · Firefox (los dos)
const compu = { viewport: { width: 1440, height: 900 } };

// Las pruebas de GitHub Pages van solo en sus proyectos, y el resto no corre ahí
const DE_PAGES = /github-pages\.spec\.js/;
const pages = { baseURL: `http://localhost:${PUERTO_PAGES}${BASE_PAGES}` };

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PUERTO}`,
  },
  testIgnore: DE_PAGES,
  projects: [
    // "desktop" es Chrome/Edge: el que más se usa en Windows (y también en Mac)
    { name: 'desktop', use: { ...compu, browserName: 'chromium' } },
    { name: 'desktop-safari', use: { ...compu, browserName: 'webkit' } },
    { name: 'desktop-firefox', use: { ...compu, browserName: 'firefox' } },
    // Laptop con Windows típica: pantalla 1920 × 1080 con el zoom del sistema en 125%
    // (viene así de fábrica), o sea 1536 × 864 en la página y cada píxel a 1,25
    {
      name: 'windows',
      use: {
        browserName: 'chromium',
        viewport: { width: 1536, height: 864 },
        deviceScaleFactor: 1.25,
        // Playwright esconde las barras de scroll; en Windows se ven y ocupan lugar
        launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
      },
    },

    // Celulares: Safari en iPhone (WebKit) y Chrome en Android (Chromium)
    { name: 'iphone', use: { ...devices['iPhone 15'] } }, // 393 × 659
    { name: 'iphone-se', use: { ...devices['iPhone SE (3rd gen)'] } }, // 375 × 547, el más chico que se sigue usando
    { name: 'android', use: { ...devices['Pixel 7'] } }, // 412 × 839
    { name: 'android-chico', use: { ...devices['Galaxy S9+'] } }, // 320 × 658, el más angosto

    // GitHub Pages (en /Nyxum/): links, estilos, fuentes y páginas, en compu y en iPhone
    { name: 'github-pages', testMatch: DE_PAGES, testIgnore: [], use: { ...compu, browserName: 'chromium', ...pages } },
    { name: 'github-pages-iphone', testMatch: DE_PAGES, testIgnore: [], use: { ...devices['iPhone 15'], ...pages } },
  ],
  // Se prueba el build real (lo mismo que se sube a Netlify), no el servidor de desarrollo.
  webServer: [
    {
      command: `npx vite build --bypass-lock --outDir ${CARPETA} && npx vite preview --bypass-lock --outDir ${CARPETA} --port ${PUERTO} --strictPort`,
      url: `http://localhost:${PUERTO}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      // BASE va en env (no en el comando) para que ande igual en Windows y en Mac
      command: `npx vite build --bypass-lock --outDir ${CARPETA_PAGES} && npx vite preview --bypass-lock --outDir ${CARPETA_PAGES} --port ${PUERTO_PAGES} --strictPort`,
      url: `http://localhost:${PUERTO_PAGES}${BASE_PAGES}`,
      env: { BASE: BASE_PAGES },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
