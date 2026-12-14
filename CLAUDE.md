# Brief: sitio web de Nyxum\*

> Instrucciones para Claude Code. Pegar este archivo en la raíz del repo `nyxum-web` como `README.md` (o `CLAUDE.md`) y pedirle a Claude Code: **"Leé el README y arrancá por la Fase 0. Usá modo plan antes de cada fase y esperá mi OK."**
> Lo que está entre `[corchetes]` está pendiente de confirmar por Stefa y Fran.

---

## 0. Herramientas disponibles

Antes de cada fase, usá las skills y plugins instalados en este proyecto:
- **frontend-design**: dirección visual y tipografía (fases 1 y 5).
- **gsap-skills** (oficiales de GreenSock): toda animación con GSAP, ScrollTrigger y SplitText (fases 2 y 3).
- **threejs-skills**: shaders y escena WebGL (fase 4).
- **Playwright MCP**: capturas y pruebas en el navegador (todas las fases).

---

## 1. Qué es Nyxum

> La marca se llamaba Nexus; desde diciembre de 2026 se llama **Nyxum** (por derechos de marca). El mail y el Instagram siguen siendo los mismos hasta que se cambien las cuentas.

Nyxum es un emprendimiento uruguayo (Montevideo) que resuelve y agiliza problemas internos de empresas con automatizaciones hechas a medida. El nombre viene de "nexo": el punto de unión entre lo que hoy se hace a mano y un proceso que se hace solo. El asterisco del logo es la firma de la marca ("siempre hay algo más para resolver").

- **Personalidad:** joven, innovadora y confiable.
- **Tono de los textos:** español rioplatense con voseo, cercano, concreto, sin humo. Frases cortas.
- **Eslogan:** "Lo repetitivo, resuelto."
- **Público:** dueños y encargados de pymes y empresas uruguayas, sin rubro fijo. No son técnicos: nada de jerga.

**Objetivo del sitio:** que una empresa entienda en 10 segundos qué hace Nyxum y nos escriba. Conversión principal: formulario de contacto.

---

## 2. Referencia visual

Referencia: https://superconscious-app.webflow.io

Tomamos de ahí el **ritmo, la fluidez y el tipo de animaciones**, no el contenido ni el violeta. Lo que usa esa web y vamos a replicar con código:

| En la referencia | Cómo se hizo allá | Cómo lo hacemos nosotros |
|---|---|---|
| Scroll suave "de manteca" | Lenis | Lenis |
| Textos que aparecen palabra por palabra con desenfoque | GSAP SplitText + ScrollTrigger | Igual |
| Círculos que convergen y forman una figura al hacer scroll | GSAP ScrollTrigger (pin + scrub) | Igual, pero forman el **asterisco de 8 puntas** |
| Tarjetas de vidrio flotando alrededor de un título gigante | GSAP parallax | Igual |
| Cielo de partículas/estrellas | particles.js (canvas) | Canvas propio, liviano |
| "3D" del hero y la banda de ondas | **Videos MP4 pre-renderizados** | **Shader WebGL en vivo** (Three.js) con nuestro degradado granulado |
| Celulares y dashboards | Imágenes diseñadas en Figma | Mini-interfaces hechas en HTML/CSS y animadas |

No usamos videos ni imágenes de stock: todo se genera con código para que pese poco y se pueda editar.

---

## 3. Identidad visual (obligatoria)

### Colores (variables CSS)
```css
--negro: #0B0B0C;       /* fondo base del sitio */
--coral: #F4502E;       /* acento principal, botones */
--coral-oscuro: #C93A1C;/* texto coral sobre fondos claros */
--lila: #CDB0F2;        /* acento secundario, palabras destacadas */
--menta: #A6E3D8;       /* acento terciario, detalles */
--blanco: #FFFFFF;      /* texto principal */
--arena: #F3F1EC;       /* fondos claros puntuales */
```
- El sitio es **oscuro** (base `--negro`). El degradado de marca (negro → coral → lila → menta, difuminado y con grano de película) es el protagonista visual.
- Verificar contraste AA en todo texto. El coral sobre negro solo para títulos grandes o botones, no para párrafos.

### Tipografías (auto-hospedadas con `@fontsource`, sin Google Fonts externo)
- **Bricolage Grotesque** (Bold/ExtraBold): títulos, logotipo, números.
- **Inter** (400/500): textos, botones, navegación.
- Títulos enormes y con interletrado ajustado (estilo referencia). Palabras destacadas en **lila**, no en itálica serif.

### Logo
- Logotipo: "Nyxum" en Bricolage Grotesque Bold + **asterisco de 8 puntas** como superíndice, en blanco.
- Isotipo: "N\*".
- Rehacer el asterisco como **SVG propio** (8 brazos iguales, puntas rectas) en `src/assets/asterisco.svg`, reutilizable como ícono, loader y elemento animado.
- El logo va siempre sobre el degradado o sobre negro con degradado detrás, nunca sobre blanco liso.

---

## 4. Stack técnico

- **Vite + HTML/CSS/JavaScript** (sin React: es un one-page y queremos que sea liviano y fácil de entender para nosotros).
- **GSAP** (core + ScrollTrigger + SplitText). GSAP es 100% gratuito, incluso para uso comercial; instalar desde el paquete público `gsap` de npm.
- **Lenis** para el scroll suave, sincronizado con ScrollTrigger.
- **Three.js** solo para los shaders del hero y de la banda. Cargarlo de forma diferida (dynamic import) para no frenar la primera carga.
- **Hosting:** Netlify (plan gratis) conectado al repo de GitHub. Formulario con **Netlify Forms**.
- Sin frameworks CSS. CSS propio con variables, `clamp()` para tipografías fluidas y mobile-first.

Estructura sugerida:
```
src/
  main.js
  styles/ (base.css, tokens.css, secciones/*.css)
  js/ (scroll.js, hero-shader.js, asterisco-scroll.js, reveals.js, ui-mocks.js)
  assets/ (asterisco.svg, iconos/*.svg)
index.html
politica-de-privacidad.html
netlify.toml
tests/
```

---

## 5. Estructura del sitio (one-page)

### 5.1 Navegación
- Barra tipo "píldora" flotante, centrada arriba, fondo vidrio (blur + borde fino semitransparente).
- Izquierda: isotipo N\*. Links: "Cómo trabajamos", "Qué automatizamos", "Contacto". Botón coral: "Hablemos".
- Al bajar se achica levemente; en mobile se vuelve un menú desplegable animado.

### 5.2 Hero
- **Fondo:** shader WebGL de degradado fluido con los 4 colores de marca, con grano de película (noise), que se mueve lento y reacciona suave a la posición del mouse. Debe verse como el logo de Nyxum en movimiento.
- **Opcional fase 2:** un asterisco 3D de vidrio (Three.js, `MeshPhysicalMaterial` con transmisión) girando lento en el centro, que refracta el degradado. Solo si rinde bien en celular; si no, se descarta.
- Contenido: "Nyxum\*" gigante, eslogan "Lo repetitivo, resuelto." y bajada: "Automatizamos las tareas que le roban horas a tu empresa."
- CTA principal coral: "Contanos qué te frena".
- Tarjeta flotante abajo a la derecha (como la de la referencia): "[Primera charla sin costo]" + botón "Agendar".
- Entrada: el logotipo aparece letra por letra con blur → nítido; el asterisco gira 45° al aparecer.

### 5.3 Del caos al nexo (sección estrella, con pin)
- Sección fijada (pin) durante ~2 pantallas de scroll, con `scrub`.
- Arranca con 8 círculos de línea fina dispersos, cada uno con un ícono de tarea manual: planilla, mail, WhatsApp, PDF, calendario, factura, carpeta, reloj.
- Al scrollear, los círculos convergen al centro, los íconos se desvanecen y las líneas se reacomodan hasta formar el **asterisco de 8 puntas**, que se tiñe con el degradado.
- Texto que acompaña: "Hoy: 8 herramientas, 20 pestañas, horas perdidas." → "Con Nyxum: un solo proceso que funciona solo."

### 5.4 Manifiesto
- Frase grande revelada palabra por palabra con blur (SplitText + ScrollTrigger), con pequeñas píldoras con ícono intercaladas entre palabras (como "Mind [ícono] Manifest" en la referencia):
  "Lo que hoy hacés **a mano**, [ícono] mañana **se hace solo**."
- Debajo, párrafo: "Analizamos cómo trabaja tu empresa, encontramos las tareas repetitivas y las convertimos en procesos automáticos. Vos te dedicás a lo importante."

### 5.5 Cómo trabajamos (`#como-trabajamos`)
- Título gigante de fondo "Así trabajamos" + 4 tarjetas de vidrio flotando alrededor con parallax a distintas velocidades:
  1. **Diagnóstico:** nos contás el problema y vemos cómo lo hacen hoy.
  2. **Diseño:** te proponemos la solución en lenguaje claro, con tiempos y costo.
  3. **Construcción y pruebas:** la programamos y la probamos a fondo antes de entregarla.
  4. **Entrega y acompañamiento:** la dejamos andando y te enseñamos a usarla.
- Cada tarjeta con número grande, ícono con borde degradé y texto corto.

### 5.6 Qué automatizamos (`#que-automatizamos`)
- Grilla 2x2 con divisores finos (como la de features de la referencia). Cada celda tiene una **mini-interfaz animada hecha en HTML/CSS** (no imágenes):
  - **Reservas y turnos:** un calendario donde se confirma un turno y sale un mail automático.
  - **Reportes automáticos:** un gráfico que se arma solo y un "Enviado al dueño ✓".
  - **Mails y mensajes:** una bandeja que se ordena y responde sola.
  - **Planillas y stock:** filas de una planilla que se completan solas.
- Las mini-UIs se animan al entrar en pantalla y en loop suave. Datos ficticios claramente genéricos (sin nombres de empresas reales).

### 5.7 Para quién
- Dos tarjetas grandes con borde degradé y fondo con estrellas sutiles:
  - **Para comercios:** "Menos tiempo con la planilla, más tiempo con tus clientes."
  - **Para empresas con equipo:** "Que tu equipo deje de copiar y pegar."
- Cada una con una mini-UI tipo panel (HTML/CSS) que entra con parallax lateral.
- [Opcional: reemplazar una tarjeta por "Caso real" con la web de reservas de La Cocina de Pedro, si tenemos permiso del cliente.]

### 5.8 Seguridad
- Sección corta y sobria: "Tus datos, cuidados."
- 3 compromisos con ícono: [acceso mínimo a tus sistemas], [nada de contraseñas por WhatsApp o mail], [tus datos se quedan en tus cuentas]. Solo poner lo que realmente cumplimos.

### 5.9 Banda de marca
- Ancho completo: "Nyxum\*" gigante sobre ondas del degradado (segundo modo del mismo shader, con líneas onduladas como la banda violeta de la referencia).

### 5.10 Contacto (`#contacto`)
- Título: "Contanos qué te frena."
- Formulario (Netlify Forms): nombre, empresa, mail, "¿Qué tarea te gustaría dejar de hacer?" (textarea), checkbox de aceptación de la política de privacidad.
- Estados de éxito y error animados (el asterisco gira al enviar).
- Alternativa visible: mail somosnexus.uy@gmail.com.

### 5.11 Footer
- "Lo repetitivo, resuelto." + mail + Instagram [usuario pendiente].
- Wordmark "NYXUM\*" gigante recortado abajo, con resplandor del degradado detrás (como el footer de la referencia).
- © 2026 Nyxum · Política de privacidad.

---

## 6. Animación: reglas generales

- Easing por defecto: `power3.out` / `expo.out`. Duraciones 0.6–1.2 s. Nada brusco.
- Solo animar `transform`, `opacity` y `filter`. Nunca `top/left/width/height`.
- Lenis + ScrollTrigger sincronizados en un único `requestAnimationFrame`.
- **`prefers-reduced-motion`:** desactivar Lenis, pins y shaders; mostrar todo estático y legible.
- **Mobile:** shader con menor resolución (o imagen estática del degradado si el dispositivo es lento), sin asterisco 3D, pins más cortos. Debe ir fluido en un Android de gama media.
- Pausar shaders cuando no están en pantalla (IntersectionObserver).
- Objetivo: 60 fps en desktop, sin tirones al scrollear.

---

## 7. Seguridad (obligatoria)

- Nada de claves, tokens ni datos sensibles en el código del front. El repo no debe tener `.env` subidos (agregar `.gitignore`).
- `netlify.toml` con cabeceras de seguridad: Content-Security-Policy estricta, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restrictiva, `X-Frame-Options: DENY`.
- Formulario con campo honeypot anti-spam (Netlify) y validación en el cliente.
- Fuentes y librerías servidas desde nuestro propio dominio (sin CDNs de terceros).
- Sin cookies ni rastreadores por ahora.
- Página `politica-de-privacidad.html` simple que explique qué datos pide el formulario y para qué (Uruguay: Ley 18.331 de protección de datos personales). [Revisar el texto con alguien que sepa antes de publicar.]
- Correr `npm audit` y no dejar vulnerabilidades altas.

---

## 8. Pruebas (obligatorias al final de cada fase)

Usar Playwright (y el MCP de Playwright para mirar el sitio):
1. Capturas de pantalla de cada sección en **desktop (1440px)** y **mobile (390px)**, revisarlas y corregir lo que se vea mal.
2. Sin errores en la consola del navegador.
3. Todos los links y anclas funcionan.
4. El formulario valida campos vacíos y mail inválido.
5. Con `prefers-reduced-motion` todo el contenido se ve y se lee.
6. Lighthouse (mobile): Performance ≥ 85, Accesibilidad ≥ 95, Buenas prácticas ≥ 95, SEO ≥ 95.
7. `npm run build` sin errores ni advertencias.

Al terminar cada fase: mostrar un resumen de qué se hizo, el resultado de las pruebas y las capturas.

---

## 9. Fases de trabajo

- **Fase 0 – Preparación:** crear proyecto Vite, instalar dependencias, tokens de color y tipografías, SVG del asterisco, `netlify.toml`, `.gitignore`, primer commit.
- **Fase 1 – Maqueta estática:** todas las secciones con su contenido y diseño final, sin animaciones. Responsive completo.
- **Fase 2 – Movimiento:** Lenis, reveals de texto, navegación, tarjetas con parallax, mini-UIs animadas.
- **Fase 3 – Sección "Del caos al nexo":** la animación del asterisco con pin y scrub.
- **Fase 4 – WebGL:** shader del hero y de la banda. Después, evaluar el asterisco 3D de vidrio.
- **Fase 5 – Pulido y salida:** accesibilidad, rendimiento, SEO (título, descripción, Open Graph con el logo), pruebas completas y deploy en Netlify.

Hacer commits chicos y descriptivos al final de cada fase y subirlos a GitHub.

---

## 10. Qué NO hacer

- No inventar testimonios, clientes, logos de empresas ni números ("+50 empresas", "ahorrá 80%"). Si hace falta un dato, dejar `[dato pendiente]`.
- No usar violeta ni azul como color principal (eso es de la referencia, no de Nyxum).
- No usar imágenes de stock ni videos pesados.
- No copiar textos, imágenes ni código de la web de referencia: solo inspirarse en el movimiento.
