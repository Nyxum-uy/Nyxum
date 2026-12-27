<?php
// Servidor de prueba con el PHP que trae `php -S`: hace lo mismo que public/.htaccess en el
// hosting (el formulario va a enviar.php y servidor/ no se puede abrir). Lo usa tests/agenda.spec.js.
//   NYXUM_PRIVADO=/tmp/x php -S localhost:8098 -t dist tests/php/router.php
$ruta = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($ruta, '/servidor/')) {
    http_response_code(403);
    exit('Prohibido');
}
if ($_SERVER['REQUEST_METHOD'] === 'POST' && preg_match('#^/(contacto/?)?$#', $ruta)) {
    require $_SERVER['DOCUMENT_ROOT'] . '/enviar.php';
    exit;
}
return false;
