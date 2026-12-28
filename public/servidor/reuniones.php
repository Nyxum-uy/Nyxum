<?php
// Solicitudes y reuniones: guardar, agendar, cambiar, cancelar y los recordatorios.
declare(strict_types=1);

require_once __DIR__ . '/correos.php';

function guardarSolicitud(string $nombre, string $empresa, string $email, string $mensaje): array
{
    $s = ['id' => nuevoId(), 'creada' => time(), 'nombre' => $nombre, 'empresa' => $empresa, 'email' => $email, 'mensaje' => $mensaje, 'revisada' => null];
    base()->prepare('INSERT INTO solicitudes (id, creada, nombre, empresa, email, mensaje) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$s['id'], $s['creada'], $nombre, $empresa, $email, $mensaje]);
    return $s;
}

function solicitud(string $id): ?array
{
    $consulta = base()->prepare('SELECT * FROM solicitudes WHERE id = ?');
    $consulta->execute([$id]);
    return $consulta->fetch() ?: null;
}

function reunionActiva(string $solicitud): ?array
{
    $consulta = base()->prepare("SELECT * FROM reuniones WHERE solicitud = ? AND estado = 'agendada'");
    $consulta->execute([$solicitud]);
    return $consulta->fetch() ?: null;
}

/** Las próximas demos agendadas, sin contar $menos (el id de una reunión): cuándo son y con quién. */
function otrasDemos(string $menos, int $cuantas = 3): array
{
    $consulta = base()->prepare("SELECT r.inicio, s.nombre, s.empresa FROM reuniones r JOIN solicitudes s ON s.id = r.solicitud
        WHERE r.estado = 'agendada' AND r.inicio > ? AND r.id <> ? ORDER BY r.inicio LIMIT ?");
    foreach ([time(), $menos, $cuantas] as $i => $valor) $consulta->bindValue($i + 1, $valor, is_int($valor) ? PDO::PARAM_INT : PDO::PARAM_STR);
    $consulta->execute();
    return $consulta->fetchAll();
}

/**
 * Marca la solicitud como revisada y le manda la agenda al cliente. false si ya estaba revisada;
 * null si el mail no salió (y queda sin confirmar, para poder probar de nuevo).
 */
function confirmarRevision(array $s): ?bool
{
    $cambio = base()->prepare('UPDATE solicitudes SET revisada = ? WHERE id = ? AND revisada IS NULL');
    $cambio->execute([time(), $s['id']]);
    if ($cambio->rowCount() === 0) return false;
    if (mandar($s['email'], $s['nombre'], alClienteRevisado($s))) return true;
    base()->prepare('UPDATE solicitudes SET revisada = NULL WHERE id = ?')->execute([$s['id']]);
    return null;
}

/**
 * Agenda o cambia la reunión. Devuelve la reunión, o un texto con el problema.
 * $quien: 'c' (el cliente) o 'n' (nosotros).
 * $calendario: dónde eligió guardarla en la página (google, apple, outlook, otro o ''); el mail la pone primero.
 */
function agendar(array $s, int $inicio, string $quien, string $calendario = ''): array|string
{
    if ($s['revisada'] === null) return 'Todavía no revisamos tu pedido.';
    if (!esTurnoValido($inicio, null, $quien === 'n')) return 'Ese horario ya no está disponible. Elegí otro.';

    // Si falta menos de un día (solo pasa cuando la movemos nosotros), el aviso de 24 h no va: diría "mañana"
    $aviso24 = $inicio - time() < 86400 ? time() : null;

    $pdo = base();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $anterior = reunionActiva($s['id']);
        if ($anterior && (int) $anterior['inicio'] === $inicio) {
            $pdo->exec('ROLLBACK');
            return 'La reunión ya está en ese horario.';
        }
        if ($anterior && !puedeCambiar((int) $anterior['inicio'], $quien)) {
            $pdo->exec('ROLLBACK');
            return yaNoSePuede((int) $anterior['inicio'], 'cambiar');
        }
        if ($anterior) {
            // Se mueve la misma reunión: mismo id (el calendario la actualiza) y una secuencia más
            $pdo->prepare('UPDATE reuniones SET inicio = ?, secuencia = secuencia + 1, aviso24 = ?, aviso1 = NULL WHERE id = ?')
                ->execute([$inicio, $aviso24, $anterior['id']]);
            $id = $anterior['id'];
        } else {
            // Si la había cancelado, retoma la misma (así sigue el mismo evento en el calendario)
            $vieja = $pdo->prepare('SELECT id FROM reuniones WHERE solicitud = ? ORDER BY creada DESC LIMIT 1');
            $vieja->execute([$s['id']]);
            $id = $vieja->fetchColumn();
            if ($id) {
                $pdo->prepare("UPDATE reuniones SET inicio = ?, estado = 'agendada', secuencia = secuencia + 1, aviso24 = ?, aviso1 = NULL WHERE id = ?")
                    ->execute([$inicio, $aviso24, $id]);
            } else {
                $id = nuevoId();
                $pdo->prepare('INSERT INTO reuniones (id, solicitud, inicio, aviso24, creada) VALUES (?, ?, ?, ?, ?)')
                    ->execute([$id, $s['id'], $inicio, $aviso24, time()]);
            }
        }
        $pdo->exec('COMMIT');
    } catch (PDOException $e) {
        $pdo->exec('ROLLBACK');
        if (str_contains($e->getMessage(), 'UNIQUE')) return 'Alguien acaba de tomar ese horario. Elegí otro.';
        throw $e;
    }

    $r = $pdo->query('SELECT * FROM reuniones WHERE id = ' . $pdo->quote($id))->fetch();
    $esCambio = (bool) $anterior;
    if ($esCambio) {
        $r['antes'] = (int) $anterior['inicio'];
        mandar($s['email'], $s['nombre'], $quien === 'n' ? alClienteMovida($s, $r) : alClienteCambiada($s, $r, $calendario));
        mandar(DESTINO, 'Nyxum', aNosotrosCambiada($s, $r, $quien === 'n'), $s['email']);
    } else {
        mandar($s['email'], $s['nombre'], alClienteAgendada($s, $r, $quien === 'c' ? $calendario : ''));
        mandar(DESTINO, 'Nyxum', aNosotrosAgendada($s, $r), $s['email']);
    }
    return $r;
}

/** Por qué ya no se puede cambiar o cancelar: empezó, o falta menos del aviso que pedimos. */
function yaNoSePuede(int $inicio, string $que): string
{
    if ($inicio <= time()) return 'La reunión ya empezó.';
    $horas = config()['limite_cambios_horas'];
    return "Faltan menos de $horas horas y ya no se puede $que desde acá. Escribinos a " . DESTINO . ' y lo vemos.';
}

function cancelar(array $s, string $quien): array|string
{
    $r = reunionActiva($s['id']);
    if (!$r) return 'No hay una reunión agendada.';
    if (!puedeCambiar((int) $r['inicio'], $quien)) return yaNoSePuede((int) $r['inicio'], 'cancelar');
    $cambio = base()->prepare("UPDATE reuniones SET estado = 'cancelada', secuencia = secuencia + 1 WHERE id = ? AND estado = 'agendada'");
    $cambio->execute([$r['id']]);
    if ($cambio->rowCount() === 0) return 'No hay una reunión agendada.';
    $r['secuencia'] = (int) $r['secuencia'] + 1;
    $r['estado'] = 'cancelada';
    mandar($s['email'], $s['nombre'], alClienteCancelada($s, $r, $quien === 'n'));
    mandar(DESTINO, 'Nyxum', aNosotrosCancelada($s, $r, $quien === 'n'), $s['email']);
    return $r;
}

/**
 * Lo corre el cron cada 5 minutos: avisos de 24 h y de 1 h antes, a los dos. Cada aviso se marca
 * antes de mandarlo, así nunca sale dos veces aunque se crucen dos corridas.
 * Devuelve cuántos avisos mandó.
 */
function mandarRecordatorios(?int $ahora = null): int
{
    $ahora ??= time();
    $pdo = base();
    $mandados = 0;
    foreach ([['aviso1', 3600, true], ['aviso24', 86400, false]] as [$columna, $antes, $unaHora]) {
        $consulta = $pdo->prepare("SELECT * FROM reuniones WHERE estado = 'agendada' AND $columna IS NULL AND inicio > ? AND inicio <= ?");
        $consulta->execute([$ahora, $ahora + $antes]);
        foreach ($consulta->fetchAll() as $r) {
            $marca = $pdo->prepare("UPDATE reuniones SET $columna = ?" . ($unaHora ? ', aviso24 = COALESCE(aviso24, ?)' : '') . " WHERE id = ? AND $columna IS NULL");
            $marca->execute($unaHora ? [$ahora, $ahora, $r['id']] : [$ahora, $r['id']]);
            if ($marca->rowCount() === 0) continue;
            $s = solicitud($r['solicitud']);
            if (!$s) continue;
            mandar($s['email'], $s['nombre'], alClienteRecordatorio($s, $r, $unaHora));
            mandar(DESTINO, 'Nyxum', aNosotrosRecordatorio($s, $r, $unaHora), $s['email']);
            $mandados++;
        }
    }
    return $mandados;
}

/** Borra lo que tiene más de un año (lo dice la política de privacidad). */
function borrarViejos(?int $ahora = null): void
{
    base()->prepare('DELETE FROM solicitudes WHERE creada < ?')->execute([($ahora ?? time()) - 365 * 86400]);
}
