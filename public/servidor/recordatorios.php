<?php
// Recordatorios de las demos (24 h y 1 h antes), limpieza de datos viejos y control semanal de la clave de Brevo.
// Lo corre el cron de cPanel cada 5 minutos (el comando está en el README):
//   php /home/USUARIO/public_html/servidor/recordatorios.php
// Desde la web no se puede abrir (servidor/.htaccess) y además solo corre por línea de comandos.
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/reuniones.php';

$mandados = mandarRecordatorios();
borrarViejos();
cuidarClaveDeBrevo();
if ($mandados) echo date('Y-m-d H:i') . " recordatorios: $mandados\n";
