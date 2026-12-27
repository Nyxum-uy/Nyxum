<?php
// Turnos libres, fechas en castellano y los links para agregar la reunión a un calendario.
declare(strict_types=1);

require_once __DIR__ . '/nucleo.php';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function fecha(int $momento): DateTimeImmutable
{
    return (new DateTimeImmutable('@' . $momento))->setTimezone(new DateTimeZone(ZONA));
}

/** "martes 5 de enero" */
function diaEnPalabras(int $momento): string
{
    $f = fecha($momento);
    return DIAS[(int) $f->format('w')] . ' ' . $f->format('j') . ' de ' . MESES[(int) $f->format('n') - 1];
}

/** "15:30" */
function hora(int $momento): string
{
    return fecha($momento)->format('H:i');
}

/** "martes 5 de enero a las 15:30" */
function diaYHora(int $momento): string
{
    return diaEnPalabras($momento) . ' a las ' . hora($momento);
}

/** "martes 5 de enero, de 15:30 a 16:00 (hora de Uruguay)" */
function cuando(int $inicio): string
{
    $fin = $inicio + config()['duracion'] * 60;
    return diaEnPalabras($inicio) . ', de ' . hora($inicio) . ' a ' . hora($fin) . ' (hora de Uruguay)';
}

/** El primer momento que se puede agendar o al que se puede pasar una reunión. Nosotros podemos con menos aviso. */
function primerTurnoPosible(?int $ahora = null, bool $nosotros = false): int
{
    return ($ahora ?? time()) + config()[$nosotros ? 'anticipacion_nosotros_horas' : 'anticipacion_horas'] * 3600;
}

/** Hasta cuándo el cliente puede cambiar o cancelar su reunión. */
function limiteDeCambios(int $inicio): int
{
    return $inicio - config()['limite_cambios_horas'] * 3600;
}

/** El cliente ('c') tiene que avisar con tiempo; nosotros ('n') podemos hasta que empieza. */
function puedeCambiar(int $inicio, string $quien, ?int $ahora = null): bool
{
    return ($ahora ?? time()) < ($quien === 'n' ? $inicio : limiteDeCambios($inicio));
}

/** ¿Es un comienzo de turno válido (dentro del horario, no bloqueado, con anticipación)? */
function esTurnoValido(int $inicio, ?int $ahora = null, bool $nosotros = false): bool
{
    $c = config();
    $f = fecha($inicio);
    $minutos = (int) $f->format('G') * 60 + (int) $f->format('i');
    if ((int) $f->format('s') !== 0 || $minutos % $c['duracion'] !== 0) return false;
    if ($minutos < $c['hora_inicio'] * 60 || $minutos + $c['duracion'] > $c['hora_fin'] * 60) return false;
    if (in_array($f->format('Y-m-d'), $c['dias_bloqueados'], true)) return false;
    $ahora ??= time();
    return $inicio >= primerTurnoPosible($ahora, $nosotros) && $inicio <= $ahora + ($c['dias_a_mostrar'] + 2) * 86400;
}

/**
 * Los turnos libres, agrupados por día:
 *   [['fecha' => '2027-01-05', 'dia' => 'martes 5 de enero', 'turnos' => [['inicio' => 1767..., 'hora' => '09:00'], ...]], ...]
 */
function turnosLibres(?int $ahora = null, bool $nosotros = false): array
{
    $c = config();
    $ahora ??= time();
    $ocupados = array_flip(array_map('intval', base()
        ->query("SELECT inicio FROM reuniones WHERE estado = 'agendada'")
        ->fetchAll(PDO::FETCH_COLUMN)));

    $dias = [];
    $hoy = fecha(primerTurnoPosible($ahora, $nosotros))->setTime(0, 0);
    for ($d = 0; $d < $c['dias_a_mostrar']; $d++) {
        $dia = $hoy->modify("+$d day");
        $turnos = [];
        for ($m = $c['hora_inicio'] * 60; $m + $c['duracion'] <= $c['hora_fin'] * 60; $m += $c['duracion']) {
            $inicio = $dia->setTime(intdiv($m, 60), $m % 60)->getTimestamp();
            if (isset($ocupados[$inicio]) || !esTurnoValido($inicio, $ahora, $nosotros)) continue;
            $turnos[] = ['inicio' => $inicio, 'hora' => hora($inicio)];
        }
        if ($turnos) $dias[] = ['fecha' => $dia->format('Y-m-d'), 'dia' => diaEnPalabras($dia->getTimestamp()), 'turnos' => $turnos];
    }
    return $dias;
}

// ---------- Agregar al calendario ----------

function titulo(array $solicitud, bool $paraNosotros): string
{
    if (!$paraNosotros) return 'Demo con Nyxum';
    $quien = linea($solicitud['nombre']) . ($solicitud['empresa'] !== '' ? ' (' . linea($solicitud['empresa']) . ')' : '');
    return "Demo Nyxum con $quien";
}

function detalle(array $solicitud, bool $paraNosotros): string
{
    $meet = config()['meet'];
    $texto = $paraNosotros
        ? 'Mail: ' . $solicitud['email'] . "\n\nLo que nos contó:\n" . $solicitud['mensaje']
        : 'Te mostramos la demo de tu automatización. Entrá a la reunión con este link.';
    return $texto . ($meet !== '' ? "\n\nGoogle Meet: $meet" : '');
}

function utc(int $momento): string
{
    return gmdate('Ymd\THis\Z', $momento);
}

function enlaceGoogle(array $solicitud, int $inicio, bool $paraNosotros): string
{
    $fin = $inicio + config()['duracion'] * 60;
    return 'https://calendar.google.com/calendar/render?' . http_build_query([
        'action' => 'TEMPLATE',
        'text' => titulo($solicitud, $paraNosotros),
        'dates' => utc($inicio) . '/' . utc($fin),
        'details' => detalle($solicitud, $paraNosotros),
        'location' => config()['meet'],
        'ctz' => ZONA,
    ], '', '&', PHP_QUERY_RFC3986);
}

function enlaceOutlook(array $solicitud, int $inicio, bool $paraNosotros): string
{
    $fin = $inicio + config()['duracion'] * 60;
    return 'https://outlook.live.com/calendar/0/action/compose?' . http_build_query([
        'subject' => titulo($solicitud, $paraNosotros),
        'startdt' => gmdate('Y-m-d\TH:i:s\Z', $inicio),
        'enddt' => gmdate('Y-m-d\TH:i:s\Z', $fin),
        'body' => detalle($solicitud, $paraNosotros),
        'location' => config()['meet'],
        'path' => '/calendar/action/compose',
        'rru' => 'addevent',
    ], '', '&', PHP_QUERY_RFC3986);
}

/** Escapa un texto para el formato de calendario (RFC 5545). */
function textoIcs(string $texto): string
{
    return str_replace(["\\", ";", ",", "\r\n", "\n"], ["\\\\", "\\;", "\\,", "\\n", "\\n"], $texto);
}

/** Corta las líneas largas como pide el formato: 75 bytes, y la que sigue empieza con un espacio. */
function plegar(string $linea): string
{
    $salida = '';
    while (strlen($linea) > 75) {
        $corte = 75;
        while ($corte > 0 && (ord($linea[$corte]) & 0xC0) === 0x80) $corte--; // no partir una letra
        $salida .= substr($linea, 0, $corte) . "\r\n ";
        $linea = substr($linea, $corte);
    }
    return $salida . $linea;
}

/**
 * El archivo .ics de la reunión. El UID es siempre el mismo para la reunión y la secuencia sube
 * con cada cambio: así el calendario actualiza el evento en vez de duplicarlo.
 */
function ics(array $solicitud, array $reunion, bool $paraNosotros, bool $cancelada = false): string
{
    $c = config();
    $inicio = (int) $reunion['inicio'];
    $lineas = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Nyxum//Agenda de demos//ES',
        'CALSCALE:GREGORIAN',
        'METHOD:' . ($cancelada ? 'CANCEL' : 'PUBLISH'),
        'BEGIN:VEVENT',
        'UID:' . $reunion['id'] . ($paraNosotros ? '-nyxum' : '-cliente') . '@nyxum.uy',
        'SEQUENCE:' . (int) $reunion['secuencia'],
        'DTSTAMP:' . utc(time()),
        'DTSTART:' . utc($inicio),
        'DTEND:' . utc($inicio + $c['duracion'] * 60),
        'SUMMARY:' . textoIcs(titulo($solicitud, $paraNosotros)),
        'DESCRIPTION:' . textoIcs(detalle($solicitud, $paraNosotros)),
        'STATUS:' . ($cancelada ? 'CANCELLED' : 'CONFIRMED'),
    ];
    if ($c['meet'] !== '') {
        $lineas[] = 'LOCATION:' . textoIcs($c['meet']);
        $lineas[] = 'URL:' . $c['meet'];
    }
    if (!$cancelada) {
        array_push($lineas, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' . textoIcs(titulo($solicitud, $paraNosotros)), 'TRIGGER:-PT15M', 'END:VALARM');
    }
    array_push($lineas, 'END:VEVENT', 'END:VCALENDAR');
    return implode("\r\n", array_map('plegar', $lineas)) . "\r\n";
}
