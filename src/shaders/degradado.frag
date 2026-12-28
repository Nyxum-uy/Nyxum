#version 300 es
// Degradado de marca de Nyxum*, vivo. Dos modos:
//   0 · hero:  manchas de coral, lila y menta sobre negro, que cambian de forma
//              despacio, como tinta en agua, y se corren un poco con el mouse.
//   1 · banda: líneas onduladas teñidas con el degradado, sobre un resplandor.
//
// Los colores van tal cual, en sRGB (sin pasar a lineal), y se mezclan como los
// radial-gradient del CSS: así el shader calza con el degradado estático que
// reemplaza. El grano de película va aparte, en CSS, para que quede nítido.

precision highp float;

uniform float uTiempo;     // segundos
uniform vec2 uResolucion;  // píxeles del lienzo
uniform vec2 uMouse;       // -1 a 1, suavizado; (0, 0) es el centro
uniform float uModo;       // 0 hero, 1 banda
uniform float uVariante;   // qué color va al frente: 0 coral (inicio), 1 lila, 2 menta, 3 coral con menta

out vec4 fragColor;

const vec3 NEGRO = vec3(0.043, 0.043, 0.047);
const vec3 CORAL = vec3(0.957, 0.314, 0.180);
const vec3 LILA = vec3(0.804, 0.690, 0.949);
const vec3 MENTA = vec3(0.651, 0.890, 0.847);

float azar(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Ruido suave (value noise) y su versión en capas (fbm)
float ruido(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(azar(i), azar(i + vec2(1.0, 0.0)), u.x),
    mix(azar(i + vec2(0.0, 1.0)), azar(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float valor = 0.0;
  float peso = 0.5;
  for (int i = 0; i < 4; i++) {
    valor += peso * ruido(p);
    p = p * 2.03 + 17.1;
    peso *= 0.5;
  }
  return valor;
}

// Una mancha de color como un radial-gradient de CSS: elipse con radios en
// proporción de la caja, que se apaga del todo al 72 % del radio
float mancha(vec2 uv, vec2 centro, vec2 radio) {
  return 1.0 - smoothstep(0.0, 0.72, length((uv - centro) / radio));
}

// Paseo lento y distinto para cada mancha
vec2 deriva(float t, float semilla) {
  return vec2(sin(t * 0.21 + semilla * 1.7), cos(t * 0.17 + semilla * 2.3)) * 0.045;
}

// El paseo de las manchas del hero: más largo que deriva() y con dos ritmos mezclados, para
// que se note el movimiento sin que se repita. Sigue siendo lento: cruzar lo que se mueve
// una mancha lleva unos 15 segundos.
vec2 paseo(float t, float semilla) {
  return vec2(
    sin(t * 0.24 + semilla * 1.7) + 0.45 * sin(t * 0.41 + semilla * 3.1),
    cos(t * 0.20 + semilla * 2.3) + 0.45 * cos(t * 0.35 + semilla * 1.3)
  ) * vec2(0.085, 0.075);
}

// Cada página interior pone otro color al frente (las mismas combinaciones que
// .cabecera__fondo[data-variante] en cabecera.css): el principal es la mancha
// grande de abajo, el segundo la de arriba a la derecha y el tercero la del borde
void paleta(out vec3 principal, out vec3 segundo, out vec3 tercero) {
  if (uVariante < 0.5) {
    principal = CORAL; segundo = LILA; tercero = MENTA;
  } else if (uVariante < 1.5) {
    principal = LILA; segundo = CORAL; tercero = MENTA;
  } else if (uVariante < 2.5) {
    principal = MENTA; segundo = LILA; tercero = CORAL;
  } else {
    principal = CORAL; segundo = MENTA; tercero = LILA;
  }
}

vec3 hero(vec2 uv, float t) {
  // El ruido usa la proporción real del lienzo, para no estirarse
  vec2 p = vec2(uv.x * uResolucion.x / uResolucion.y, uv.y) * 1.4;
  vec2 tinta = vec2(
    fbm(p + vec2(0.0, t * 0.07)),
    fbm(p + vec2(5.2, -t * 0.06))
  );
  // Las manchas se deforman con el ruido y siguen al mouse, cada una a su ritmo
  vec2 w = uv + (tinta - 0.5) * 0.24;
  vec2 m = uMouse * 0.5;

  vec3 principal, segundo, tercero;
  paleta(principal, segundo, tercero);
  // En las páginas interiores el color va un poco más bajo y se mueve menos: hay texto encima
  float fuerza = uVariante < 0.5 ? 1.0 : 0.82;
  float viaje = uVariante < 0.5 ? 1.0 : 0.6;

  // Mismas capas que el CSS, de abajo hacia arriba (y = 0 es el borde de abajo)
  vec3 color = NEGRO;
  color = mix(color, tercero, fuerza * 0.5 * mancha(w, vec2(1.02, 0.28) + viaje * paseo(t, 1.0) + m * 0.05, vec2(0.26, 0.32)));
  color = mix(color, segundo, fuerza * 0.22 * mancha(w, vec2(0.56, 0.48) + viaje * paseo(t, 2.0) + m * 0.09, vec2(0.30, 0.36)));
  color = mix(color, segundo, fuerza * 0.62 * mancha(w, vec2(0.82, 0.66) + viaje * paseo(t, 3.0) + m * 0.06, vec2(0.40, 0.52)));
  color = mix(color, principal, fuerza * 0.42 * mancha(w, vec2(0.40, -0.04) + viaje * paseo(t, 4.0) + m * 0.04, vec2(0.38, 0.44)));
  color = mix(color, principal, fuerza * 0.78 * mancha(w, vec2(0.74, 0.08) + viaje * paseo(t, 5.0) + m * 0.07, vec2(0.42, 0.48)));
  return color;
}

vec3 banda(vec2 uv, float t) {
  // Resplandor de fondo (las mismas manchas que el CSS de la banda)
  vec3 color = NEGRO;
  color = mix(color, MENTA, 0.3 * mancha(uv, vec2(1.0, 0.1) + deriva(t, 1.0), vec2(0.30, 0.50)));
  color = mix(color, LILA, 0.42 * mancha(uv, vec2(0.72, 0.6) + deriva(t, 2.0), vec2(0.50, 0.70)));
  color = mix(color, CORAL, 0.5 * mancha(uv, vec2(0.30, 0.4) + deriva(t, 3.0), vec2(0.55, 0.70)));

  // Cada línea es un valor entero de "campo". Como la fase de la onda cambia con
  // la altura, las líneas se juntan y se abren; el mouse las corre de costado.
  float fase = t * 0.35 + uMouse.x * 0.6;
  float desvio =
    0.10 * sin(uv.x * 5.0 + fase + uv.y * 3.0) +
    0.05 * sin(uv.x * 9.0 - fase * 1.4 + uv.y * 5.0) +
    0.06 * (fbm(vec2(uv.x * 2.0, uv.y * 1.5) + t * 0.05) - 0.5);
  float campo = (uv.y + desvio) * 18.0;

  // Trazo de ~1,2 px con bordes suavizados, sin importar la resolución
  float distancia = abs(fract(campo + 0.5) - 0.5) / fwidth(campo);
  float linea = 1.0 - smoothstep(0.0, 1.2, distancia);

  // El trazo va de coral a lila a menta, y un brillo recorre cada línea
  vec3 trazo = uv.x < 0.5 ? mix(CORAL, LILA, uv.x * 2.0) : mix(LILA, MENTA, uv.x * 2.0 - 1.0);
  float brillo = 0.5 + 0.5 * sin(uv.x * 3.0 - t * 0.8 + floor(campo) * 0.6);
  return mix(color, trazo, 0.75 * linea * (0.45 + 0.55 * brillo));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolucion;
  vec3 color = uModo < 0.5 ? hero(uv, uTiempo) : banda(uv, uTiempo);
  // Un poco de ruido fino para que el degradado no se vea en escalones
  color += (azar(gl_FragCoord.xy + fract(uTiempo)) - 0.5) / 255.0;
  fragColor = vec4(color, 1.0);
}
