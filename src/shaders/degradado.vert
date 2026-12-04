#version 300 es
// Un triángulo que tapa todo el lienzo (sin buffers: sale del número de vértice).
// El dibujo lo hace el fragment shader.
void main() {
  vec2 punto = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(punto, 0.0, 1.0);
}
