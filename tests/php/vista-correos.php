<?php
// Arma los mails con datos de ejemplo y los deja como HTML en una carpeta, para mirarlos y sacarles
// capturas (tests/agenda.spec.js). No manda nada.
//   NYXUM_PRIVADO=/tmp/x php tests/php/vista-correos.php /tmp/x/vista
declare(strict_types=1);

require_once __DIR__ . '/../../public/servidor/reuniones.php';

$carpeta = $argv[1] ?? (carpetaPrivada() . '/vista');
if (!is_dir($carpeta)) mkdir($carpeta, 0700, true);

$s = [
    'id' => '0123456789abcdef',
    'creada' => time(),
    'nombre' => 'Ana Pérez',
    'empresa' => 'Ferretería del Centro',
    'email' => 'ana@ejemplo.com',
    'mensaje' => "Todos los lunes paso las ventas de la semana a una planilla.\nMe lleva toda la mañana.",
    'revisada' => time(),
];
$r = ['id' => 'fedcba9876543210', 'solicitud' => $s['id'], 'inicio' => strtotime('+3 days 15:30'), 'estado' => 'agendada', 'secuencia' => 0];
$r['otras'] = [
    ['inicio' => strtotime('+4 days 10:00'), 'nombre' => 'Luis Gómez', 'empresa' => 'Taller Sur'],
    ['inicio' => strtotime('+6 days 17:30'), 'nombre' => 'Carla', 'empresa' => ''],
];
$movida = $r + ['antes' => strtotime('+5 days 10:00')];
// Para los recordatorios, la reunión tiene que estar cerca
$manana = ['inicio' => time() + 23 * 3600] + $r;
$enUnaHora = ['inicio' => time() + 3300] + $r;

$correos = [
    'cliente-1-recibido' => alClienteRecibido($s),
    'cliente-2-revisado' => alClienteRevisado($s),
    'cliente-3-agendada' => alClienteAgendada($s, $r),
    'cliente-3b-agendada-con-calendario' => alClienteAgendada($s, $r, 'google'),
    'cliente-4-cambiada-por-cliente' => alClienteCambiada($s, $movida),
    'cliente-5-cambiada-por-nosotros' => alClienteMovida($s, $movida),
    'cliente-6-cancelada' => alClienteCancelada($s, $r, false),
    'cliente-7-recordatorio-24h' => alClienteRecordatorio($s, $manana, false),
    'cliente-8-recordatorio-1h' => alClienteRecordatorio($s, $enUnaHora, true),
    'nosotros-1-nuevo' => aNosotrosNuevo($s),
    'nosotros-2-agendada' => aNosotrosAgendada($s, $r),
    'nosotros-3-cambiada' => aNosotrosCambiada($s, $movida, false),
    'nosotros-4-cancelada' => aNosotrosCancelada($s, $r, false),
    'nosotros-5-recordatorio-24h' => aNosotrosRecordatorio($s, $manana, false),
    'nosotros-6-recordatorio-1h' => aNosotrosRecordatorio($s, $enUnaHora, true),
];
foreach ($correos as $nombre => $correo) {
    file_put_contents("$carpeta/$nombre.html", $correo['html']);
    file_put_contents("$carpeta/$nombre.txt", $correo['asunto'] . "\n\n" . $correo['texto']);
    if ($correo['adjunto']) file_put_contents("$carpeta/$nombre.ics", $correo['adjunto']['contenido']);
}
echo implode("\n", array_keys($correos)) . "\n";
