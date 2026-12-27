<?php
// Un Brevo de mentira para las pruebas: anota cada pedido y contesta como el de verdad.
// La clave "vencida" da 401. Lo usa tests/agenda.spec.js.
$clave = $_SERVER['HTTP_API_KEY'] ?? '';
$ruta = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
file_put_contents(getenv('PEDIDOS'), json_encode([
    'metodo' => $_SERVER['REQUEST_METHOD'],
    'ruta' => $ruta,
    'clave' => $clave,
    'cuerpo' => json_decode((string) file_get_contents('php://input'), true),
], JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
header('Content-Type: application/json');
if ($clave === 'vencida') {
    http_response_code(401);
    exit('{"message":"Key not found","code":"unauthorized"}');
}
http_response_code($ruta === '/smtp/email' ? 201 : 200);
echo '{"messageId":"<prueba@nyxum.uy>"}';
