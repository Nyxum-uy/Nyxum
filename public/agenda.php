<?php
// API de las páginas /revision/ y /reunion/. Responde JSON.
//   POST accion=estado    t=link firmado            → qué mostrar en la página
//   POST accion=confirmar t=r...                    → nosotros confirmamos la revisión
//   POST accion=agendar   t=c... o n...  inicio=…  calendario=…  → agenda o cambia la reunión
//   POST accion=cancelar  t=c... o n...             → cancela la reunión
//   GET  accion=ics       t=c... o n...             → el archivo para agregarla al calendario
// Lo que cambia algo va solo por POST: los programas de correo que abren los links para revisarlos
// no pueden confirmar ni cancelar nada por accidente.
declare(strict_types=1);

require_once __DIR__ . '/servidor/reuniones.php';

header('X-Robots-Tag: noindex');

$metodo = $_SERVER['REQUEST_METHOD'] ?? '';
$accion = (string) ($metodo === 'POST' ? ($_POST['accion'] ?? '') : ($_GET['accion'] ?? ''));
$token = (string) ($metodo === 'POST' ? ($_POST['t'] ?? '') : ($_GET['t'] ?? ''));

if (!dentroDelLimite('agenda', 120)) json(429, ['error' => 'Demasiados intentos seguidos. Probá en un rato.']);

// El archivo de calendario se baja con un link común (desde el mail)
if ($metodo === 'GET' && $accion === 'ics') {
    $firma = leerFirma($token, ['c', 'n']);
    $s = $firma ? solicitud($firma[1]) : null;
    $r = $s ? reunionActiva($s['id']) : null;
    if (!$r) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        exit('No hay una reunión agendada con este link.');
    }
    header('Content-Type: text/calendar; charset=utf-8');
    // "inline": el iPhone muestra enseguida la ficha para agregarla; los demás la bajan igual
    header('Content-Disposition: inline; filename="demo-nyxum.ics"');
    header('Cache-Control: no-store');
    echo ics($s, $r, $firma[0] === 'n');
    exit;
}

if ($metodo !== 'POST') {
    header('Allow: POST');
    json(405, ['error' => 'Método no permitido.']);
}
if (!mismoOrigen()) json(403, ['error' => 'Pedido no permitido.']);

$firma = leerFirma($token, ['r', 'c', 'n']);
$s = $firma ? solicitud($firma[1]) : null;
if (!$s) json(404, ['error' => 'Este link no es válido o ya venció. Escribinos a ' . DESTINO . '.']);
[$rol] = $firma;

/** Lo que ve cada página. Al cliente no se le devuelve más de lo que ya sabe. */
function estado(array $s, string $rol): array
{
    $r = reunionActiva($s['id']);
    $datos = [
        'rol' => $rol,
        'nombre' => $rol === 'c' ? saludo($s['nombre']) : linea($s['nombre']),
        'revisada' => $s['revisada'] !== null,
        'reunion' => $r ? [
            'inicio' => (int) $r['inicio'],
            'cuando' => cuando((int) $r['inicio']),
            'dia' => diaEnPalabras((int) $r['inicio']),
            'hora' => hora((int) $r['inicio']),
            'fin' => hora((int) $r['inicio'] + config()['duracion'] * 60),
            'limite' => diaYHora(limiteDeCambios((int) $r['inicio'])),
        ] : null,
        'puede_cambiar' => $r ? puedeCambiar((int) $r['inicio'], $rol) : true,
        'duracion' => config()['duracion'],
        'anticipacion_horas' => config()['anticipacion_horas'],
        'limite_horas' => config()['limite_cambios_horas'],
        'hoy' => date('Y-m-d'),
    ];
    if ($rol !== 'c') {
        $datos += [
            'empresa' => linea($s['empresa']), 'email' => $s['email'], 'mensaje' => $s['mensaje'],
            'recibido' => diaYHora((int) $s['creada']),
            'revisado' => $s['revisada'] !== null ? diaYHora((int) $s['revisada']) : null,
        ];
    }
    if ($r && $rol !== 'r') {
        $datos['meet'] = config()['meet'];
        $datos['calendario'] = [
            'google' => enlaceGoogle($s, (int) $r['inicio'], $rol === 'n'),
            'outlook' => enlaceOutlook($s, (int) $r['inicio'], $rol === 'n'),
            'ics' => '/agenda.php?' . http_build_query(['accion' => 'ics', 't' => firmar($rol, $s['id'])]),
        ];
    }
    if ($rol !== 'r' && $s['revisada'] !== null) $datos['turnos'] = turnosLibres(null, $rol === 'n');
    return $datos;
}

switch ($accion) {
    case 'estado':
        json(200, estado($s, $rol));

    case 'confirmar':
        if ($rol !== 'r') json(403, ['error' => 'Este link no sirve para eso.']);
        $nueva = confirmarRevision($s);
        if ($nueva === null) json(502, ['error' => 'No pudimos mandarle el mail al cliente. Probá de nuevo en un rato.']);
        json(200, ['confirmada' => $nueva, 'ya_estaba' => !$nueva] + estado(solicitud($s['id']), $rol));

    case 'agendar':
        if ($rol === 'r') json(403, ['error' => 'Este link no sirve para eso.']);
        $inicio = filter_var($_POST['inicio'] ?? '', FILTER_VALIDATE_INT);
        if ($inicio === false) json(422, ['error' => 'Elegí un horario.']);
        $calendario = (string) ($_POST['calendario'] ?? '');
        $resultado = agendar($s, $inicio, $rol, array_key_exists($calendario, CALENDARIOS) ? $calendario : '');
        if (is_string($resultado)) json(409, ['error' => $resultado] + estado($s, $rol));
        json(200, ['agendada' => true] + estado($s, $rol));

    case 'cancelar':
        if ($rol === 'r') json(403, ['error' => 'Este link no sirve para eso.']);
        $resultado = cancelar($s, $rol);
        if (is_string($resultado)) json(409, ['error' => $resultado] + estado($s, $rol));
        json(200, ['cancelada' => true] + estado($s, $rol));

    default:
        json(400, ['error' => 'Acción desconocida.']);
}
