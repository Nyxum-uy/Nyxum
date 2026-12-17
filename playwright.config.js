import { defineConfig, devices } from '@playwright/test';

const PUERTO = 4173;

// Las pruebas arman el sitio en su propia carpeta: así no chocan con `npm run go-live`,
// que va rearmando dist/ mientras está abierto.
const CARPETA = 'dist-pruebas';

// Compu: los tres motores que usa la gente en Windows y en Mac.
//   Chromium = Chrome y Edge (Windows y Mac) · WebKit = Safari (Mac) · Firefox (los dos)
const compu = { viewport: { width: 1440, height: 900 } };

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PUERTO}`,
  },
  projects: [
    // "desktop" es Chrome/Edge: el que más se usa en Windows (y también en Mac)
    { name: 'desktop', use: { ...compu, browserName: 'chromium' } },
    { name: 'desktop-safari', use: { ...compu, browserName: 'webkit' } },
    { name: 'desktop-firefox', use: { ...compu, browserName: 'firefox' } },

    // Celulares: Safari en iPhone (WebKit) y Chrome en Android (Chromium)
    { name: 'iphone', use: { ...devices['iPhone 15'] } }, // 393 × 659
    { name: 'iphone-se', use: { ...devices['iPhone SE (3rd gen)'] } }, // 375 × 547, el más chico que se sigue usando
    { name: 'android', use: { ...devices['Pixel 7'] } }, // 412 × 839
    { name: 'android-chico', use: { ...devices['Galaxy S9+'] } }, // 320 × 658, el más angosto
  ],
  // Se prueba el build real (lo mismo que se sube a Netlify), no el servidor de desarrollo.
  webServer: {
    command: `npx vite build --bypass-lock --outDir ${CARPETA} && npx vite preview --outDir ${CARPETA} --port ${PUERTO} --strictPort`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
