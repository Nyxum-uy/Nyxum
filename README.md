# Nexus\* · sitio web

Lo repetitivo, resuelto. One-page de Nexus hecho con Vite, HTML, CSS y JavaScript (sin frameworks).
El brief completo y las fases de trabajo están en [CLAUDE.md](CLAUDE.md).

## Requisitos

- Node 26 (la versión está en `.nvmrc`; Netlify usa la misma).

## Comandos

```bash
npm install                       # instalar dependencias (la primera vez)
npx playwright install chromium   # navegador para las pruebas (la primera vez)

npm run dev       # servidor local con recarga en vivo → http://localhost:5173
npm run build     # genera el sitio final en dist/
npm run preview   # sirve dist/ para verlo como va a quedar publicado
npm test          # pruebas con Playwright (desktop 1440px y mobile 390px)
```

Las pruebas guardan capturas en `capturas/` para revisarlas (esa carpeta no se sube al repo).

Funciona igual en Windows y en Mac. El MCP de Playwright para Claude Code (`.mcp.json`) se arranca con
`node` desde `node_modules`, así no depende de `cmd` (Windows) ni de la terminal de Mac: solo hace falta `npm install`.

## Estructura

```
index.html                  página principal
politica-de-privacidad.html
netlify.toml                build y cabeceras de seguridad
src/
  main.js                   punto de entrada: fuentes y estilos
  styles/tokens.css         colores, tipografía, espacios y movimiento
  styles/base.css           reset y estilos globales
  styles/secciones/         un CSS por sección
  js/                       animaciones y lógica de cada sección
  assets/asterisco.svg      el asterisco de 8 puntas
  assets/iconos/
public/favicon.svg
tests/                      pruebas de Playwright
```

## Publicación

Netlify (plan gratis) conectado a este repo: una vez conectado (Fase 5), cada push a `main` publica el sitio.
El formulario usa Netlify Forms. No hay claves ni datos sensibles en el código.
