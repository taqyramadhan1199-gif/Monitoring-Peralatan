<?php
/**
 * API Dashboard Monitoring Operasional Peralatan
 * Stasiun Meteorologi Djalaluddin Gorontalo
 *
 * Butuh PHP 7.4+ (tanpa database). Data disimpan di file JSON.
 * Folder data harus bisa ditulis oleh web server dan TIDAK boleh diakses langsung dari browser.
 */
declare(strict_types=1);

// ====== PENGATURAN ======
// Lebih aman bila folder data diletakkan di luar folder web, mis. '/var/lib/stamet-ops'
const DATA_DIR = __DIR__ . '/data';
const PIN_ADMIN_AWAL = '1234';   // dipakai hanya saat file data pertama kali dibuat
const PIN_TEKNISI_AWAL = '0000';
const MAKS_LOG = 20000;
const MAKS_FOTO_LOG = 4;
// =========================

const STATUS = ['ok', 'warn', 'down', 'mnt'];
const JENIS = ['cek', 'gangguan', 'kal', 'pm', 'cm'];

session_name('STAMETOPS');
session_set_cookie_params([
    'httponly' => true,
    'samesite' => 'Strict',
    'secure'   => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
]);
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out(int $code, array $body): void
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

function nowMs(): int { return (int) round(microtime(true) * 1000); }

/** Buka file data dengan kunci, jalankan $fn, simpan bila $fn mengembalikan state baru. */
function withState(bool $write, callable $fn)
{
    if (!is_dir(DATA_DIR) && !mkdir(DATA_DIR, 0770, true)) out(500, ['error' => 'Folder data tidak bisa dibuat']);
    $file = DATA_DIR . '/state.json';
    $fp = fopen($file, 'c+');
    if (!$fp) out(500, ['error' => 'File data tidak bisa dibuka. Periksa izin tulis folder data.']);
    flock($fp, $write ? LOCK_EX : LOCK_SH);
    $raw = stream_get_contents($fp);
    $s = $raw ? json_decode($raw, true) : null;
    if (!is_array($s)) {
        if (!$write) { // butuh kunci tulis untuk membuat data awal
            flock($fp, LOCK_UN); fclose($fp);
            return withState(true, $fn);
        }
        $s = initState();
        ensureLids($s);
        $raw = '';
    } elseif ($write && ensureLids($s)) {
        $raw = ''; // simpan migrasi id catatan
    } elseif (!$write && (!isset($s['trash']) || array_filter($s['logs'], fn($l) => !validLid($l['lid'] ?? null)))) {
        flock($fp, LOCK_UN); fclose($fp);
        return withState(true, $fn);
    }
    $res = $fn($s);
    $hasOut = false; $outv = null;
    if (is_array($res) && array_key_exists('__out', $res)) { $hasOut = true; $outv = $res['__out']; unset($res['__out']); }
    if ($write && is_array($res) && isset($res['__save'])) {
        unset($res['__save']);
        $json = json_encode($res, JSON_UNESCAPED_UNICODE);
        ftruncate($fp, 0); rewind($fp); fwrite($fp, $json); fflush($fp);
        @copy($file, DATA_DIR . '/state.backup.json');
        $s = $res;
    } elseif ($write && $raw === '') {
        $json = json_encode($s, JSON_UNESCAPED_UNICODE);
        ftruncate($fp, 0); rewind($fp); fwrite($fp, $json); fflush($fp);
    }
    flock($fp, LOCK_UN); fclose($fp);
    return $hasOut ? $outv : $s;
}

function initState(): array
{
    $seedFile = DATA_DIR . '/seed.json';
    $s = is_file($seedFile) ? json_decode((string) file_get_contents($seedFile), true) : null;
    if (!is_array($s)) out(500, ['error' => 'seed.json tidak ditemukan atau rusak']);
    $s['auth'] = ['admin' => password_hash(PIN_ADMIN_AWAL, PASSWORD_DEFAULT), 'users' => [], 'dutyPerm' => []];
    foreach ($s['techs'] ?? [] as $n) $s['auth']['users'][$n] = password_hash(PIN_TEKNISI_AWAL, PASSWORD_DEFAULT);
    unset($s['dutyPerm']);
    return $s;
}

function pub(array $s): array
{
    $p = $s;
    $p['dutyPerm'] = $s['auth']['dutyPerm'] ?? [];
    unset($p['auth'], $p['trash']);
    return $p;
}

function newLid(): string { return base_convert((string) nowMs(), 10, 36) . bin2hex(random_bytes(4)); }
function validLid($v): bool { return is_string($v) && preg_match('/^[a-z0-9]{6,40}$/', $v) === 1; }
function ensureLids(array &$s): bool
{
    $ch = false;
    foreach ($s['logs'] as &$l) if (!validLid($l['lid'] ?? null)) { $l['lid'] = newLid(); $ch = true; }
    unset($l);
    if (!isset($s['trash']) || !is_array($s['trash'])) { $s['trash'] = []; $ch = true; }
    return $ch;
}

function me(array $s): ?array
{
    if (empty($_SESSION['user'])) return null;
    $n = $_SESSION['user'];
    $admin = !empty($_SESSION['admin']);
    if (!$admin && !isset($s['auth']['users'][$n])) return null;
    return ['n' => $n, 'admin' => $admin, 'canDuty' => $admin || in_array($n, $s['auth']['dutyPerm'] ?? [], true)];
}

function photoPath(string $id, bool $thumb = false): string { return DATA_DIR . '/photos/' . $id . ($thumb ? '_t' : '') . '.jpg'; }
function validPhotoId($v): bool { return is_string($v) && preg_match('/^[a-f0-9]{24}$/', $v) === 1; }
function cleanPh($ph): array
{
    $out = [];
    foreach ((array) $ph as $id) {
        $id = (string) $id;
        if (validPhotoId($id) && is_file(photoPath($id)) && !in_array($id, $out, true)) $out[] = $id;
        if (count($out) >= MAKS_FOTO_LOG) break;
    }
    return $out;
}
function str($v, int $max): string { return mb_substr(trim((string) $v), 0, $max); }
function int0($v, int $max): int { return max(0, min($max, (int) $v)); }

function cleanItems(array $in, array $old, bool $allowMeta): array
{
    $byId = [];
    foreach ($in as $i) if (is_array($i) && isset($i['id'])) $byId[(string) $i['id']] = $i;
    $outItems = [];
    foreach ($old as $o) {
        $i = $byId[$o['id']] ?? $o;
        $n = $o;
        $n['s'] = in_array($i['s'] ?? '', STATUS, true) ? $i['s'] : $o['s'];
        $n['note'] = str($i['note'] ?? '', 500);
        $n['by'] = str($i['by'] ?? '', 150);
        $n['t'] = (int) ($i['t'] ?? $o['t']);
        if ($o['id'] === 'h2') {
            $n['inst'] = int0($i['inst'] ?? 0, 99);
            $ps = $i['psi'] ?? null;
            if ($ps !== null && $ps !== '' && is_numeric($ps)) $n['psi'] = round(max(0, min(10000, (float) $ps)), 1); else unset($n['psi']);
            $n['full'] = int0($i['full'] ?? 0, 99);
            $n['empty'] = int0($i['empty'] ?? 0, 99);
        }
        if ($allowMeta) {
            $n['n'] = str($i['n'] ?? $o['n'], 80);
            $n['d'] = str($i['d'] ?? $o['d'], 120);
        }
        $outItems[] = $n;
    }
    return $outItems;
}

function cleanLogs(array $in, array $ids): array
{
    $outLogs = [];
    foreach (array_slice($in, -MAKS_LOG) as $l) {
        if (!is_array($l) || !in_array($l['id'] ?? '', $ids, true)) continue;
        $row = [
            'lid' => validLid($l['lid'] ?? null) ? $l['lid'] : newLid(),
            't' => (int) ($l['t'] ?? 0),
            'id' => $l['id'],
            'j' => in_array($l['j'] ?? '', JENIS, true) ? $l['j'] : 'cek',
            'from' => in_array($l['from'] ?? '', STATUS, true) ? $l['from'] : 'ok',
            'to' => in_array($l['to'] ?? '', STATUS, true) ? $l['to'] : 'ok',
            'note' => str($l['note'] ?? '', 500),
            'by' => str($l['by'] ?? '', 150),
        ];
        $ph = cleanPh($l['ph'] ?? []);
        if ($ph) $row['ph'] = $ph;
        if (isset($l['ed']) && is_array($l['ed'])) $row['ed'] = ['n' => str($l['ed']['n'] ?? '', 80), 't' => (int) ($l['ed']['t'] ?? 0)];
        $outLogs[] = $row;
    }
    return $outLogs;
}

function body(): array
{
    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'stamet') out(400, ['error' => 'Permintaan tidak valid']);
    $b = json_decode((string) file_get_contents('php://input'), true);
    return is_array($b) ? $b : [];
}

$action = $_GET['action'] ?? 'state';
$method = $_SERVER['REQUEST_METHOD'];

if ($action === 'state' && $method === 'GET') {
    $s = withState(false, fn($s) => $s);
    out(200, ['state' => pub($s), 'me' => me($s)]);
}

if ($action === 'photo' && $method === 'GET') {
    $s = withState(false, fn($s) => $s);
    if (!me($s)) out(401, ['error' => 'Silakan masuk untuk melihat foto']);
    $id = (string) ($_GET['id'] ?? '');
    if (!validPhotoId($id)) out(404, ['error' => 'Foto tidak ditemukan']);
    $f = photoPath($id, ($_GET['s'] ?? '') === 't');
    if (!is_file($f)) $f = photoPath($id);
    if (!is_file($f)) out(404, ['error' => 'Foto tidak ditemukan']);
    header('Content-Type: image/jpeg');
    header('Cache-Control: private, max-age=604800');
    header('Content-Length: ' . filesize($f));
    readfile($f);
    exit;
}

if ($method !== 'POST') out(405, ['error' => 'Metode tidak diizinkan']);

if ($action === 'upload') {
    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'stamet') out(400, ['error' => 'Permintaan tidak valid']);
    $s = withState(false, fn($s) => $s);
    if (!me($s)) out(401, ['error' => 'Silakan masuk terlebih dahulu']);
    $forId = (string) ($_GET['thumb'] ?? '');
    if ($forId !== '' && !validPhotoId($forId)) out(422, ['error' => 'Foto tidak valid']);
    $buf = (string) file_get_contents('php://input');
    if (strlen($buf) > ($forId !== '' ? 600000 : 5000000)) out(413, ['error' => 'Ukuran foto terlalu besar']);
    if (strlen($buf) < 100 || substr($buf, 0, 3) !== "\xFF\xD8\xFF") out(415, ['error' => 'File harus berupa gambar JPEG']);
    if (!is_dir(DATA_DIR . '/photos') && !mkdir(DATA_DIR . '/photos', 0770, true)) out(500, ['error' => 'Folder foto tidak bisa dibuat']);
    if ($forId !== '') {
        if (!is_file(photoPath($forId))) out(404, ['error' => 'Foto utama tidak ditemukan']);
        file_put_contents(photoPath($forId, true), $buf);
        out(200, ['id' => $forId]);
    }
    $id = bin2hex(random_bytes(12));
    file_put_contents(photoPath($id), $buf);
    out(200, ['id' => $id]);
}
$b = body();

if ($action === 'login') {
    $fails = $_SESSION['fails'] ?? [];
    $fails = array_values(array_filter($fails, fn($t) => $t > time() - 300));
    if (count($fails) >= 5) out(429, ['error' => 'Terlalu banyak percobaan. Coba lagi 5 menit lagi.']);
    $user = str($b['user'] ?? '', 80);
    $pin = (string) ($b['pin'] ?? '');
    $s = withState(false, fn($s) => $s);
    $hash = $user === 'Admin' ? ($s['auth']['admin'] ?? '') : ($s['auth']['users'][$user] ?? '');
    if (!$hash || !password_verify($pin, $hash)) {
        $fails[] = time(); $_SESSION['fails'] = $fails;
        usleep(600000);
        out(403, ['error' => 'PIN salah']);
    }
    session_regenerate_id(true);
    $_SESSION['user'] = $user;
    $_SESSION['admin'] = $user === 'Admin';
    $_SESSION['fails'] = [];
    out(200, ['me' => me($s)]);
}

if ($action === 'logout') {
    $_SESSION = [];
    session_destroy();
    out(200, ['ok' => true]);
}

// ---- butuh login ----
$snap = withState(false, fn($s) => $s);
$me = me($snap);
if (!$me) out(401, ['error' => 'Silakan masuk terlebih dahulu']);

if ($action === 'save') {
    $res = withState(true, function ($s) use ($b, $me) {
        if ((int) ($b['rev'] ?? -1) !== (int) $s['rev']) return ['__out' => ['conflict' => true, 's' => $s]];
        $ids = array_column($s['items'], 'id');
        $s['items'] = cleanItems((array) ($b['items'] ?? []), $s['items'], false);
        // Log bersifat tambah-saja: catatan lama tidak bisa dihapus atau diubah lewat simpan biasa
        $have = array_flip(array_column(array_merge($s['logs'], $s['trash']), 'lid'));
        $fresh = array_filter((array) ($b['logs'] ?? []), fn($l) => is_array($l) && validLid($l['lid'] ?? null) && !isset($have[$l['lid']]));
        foreach (cleanLogs(array_values($fresh), $ids) as $l) {
            unset($l['ed']);
            if (!isset($have[$l['lid']])) { $s['logs'][] = $l; $have[$l['lid']] = 1; }
        }
        $s['logs'] = array_slice($s['logs'], -MAKS_LOG);
        $duty =array_values(array_intersect($s['techs'], (array) ($b['duty'] ?? [])));
        if ($duty !== array_values($s['duty'] ?? [])) {
            if (!$me['canDuty']) return ['__out' => ['forbidden' => true, 's' => $s]];
            $s['duty'] = $duty;
            $s['dutyBy'] = ['n' => $me['n'], 't' => nowMs()];
        }
        $s['rev'] = (int) $s['rev'] + 1;
        $s['updated'] = nowMs();
        $s['sample'] = false;
        $s['__save'] = true;
        $s['__out'] = ['saved' => true];
        return $s;
    });
    $cur = withState(false, fn($s) => $s);
    if (!empty($res['conflict'])) out(409, ['error' => 'Data sudah diubah pengguna lain', 'state' => pub($cur)]);
    if (!empty($res['forbidden'])) out(403, ['error' => 'Tidak punya izin mengubah teknisi on duty', 'state' => pub($cur)]);
    out(200, ['state' => pub($cur), 'me' => me($cur)]);
}

if ($action === 'logEdit' || $action === 'logDelete') {
    $res = withState(true, function ($s) use ($b, $me, $action) {
        $idx = null;
        foreach ($s['logs'] as $k => $l) if (($l['lid'] ?? '') === (string) ($b['lid'] ?? '')) { $idx = $k; break; }
        if ($idx === null) return ['__out' => [404, 'Catatan tidak ditemukan (mungkin sudah dihapus)']];
        $l = $s['logs'][$idx];
        $own = in_array($me['n'], array_map('trim', explode(',', (string) ($l['by'] ?? ''))), true);
        if (!$me['admin'] && !$own) return ['__out' => [403, 'Hanya Admin atau petugas yang tercatat yang boleh mengubah catatan ini']];
        if ($action === 'logDelete') {
            array_splice($s['logs'], $idx, 1);
            $l['del'] = ['n' => $me['n'], 't' => nowMs()];
            $s['trash'][] = $l;
            $s['trash'] = array_slice($s['trash'], -1000);
        } else {
            $note = str($b['note'] ?? '', 500);
            $by = str($b['by'] ?? '', 150);
            if ($note === '') return ['__out' => [422, 'Keterangan tidak boleh kosong']];
            if ($by === '') return ['__out' => [422, 'Pilih minimal 1 petugas']];
            if (in_array($b['id'] ?? '', array_column($s['items'], 'id'), true)) $l['id'] = $b['id'];
            if (in_array($b['j'] ?? '', JENIS, true)) $l['j'] = $b['j'];
            $l['note'] = $note; $l['by'] = $by;
            if ((int) ($b['t'] ?? 0) > 0) $l['t'] = (int) $b['t'];
            if (isset($b['ph']) && is_array($b['ph'])) { $ph = cleanPh($b['ph']); if ($ph) $l['ph'] = $ph; else unset($l['ph']); }
            $l['ed'] = ['n' => $me['n'], 't' => nowMs()];
            $s['logs'][$idx] = $l;
        }
        $s['rev'] = (int) $s['rev'] + 1;
        $s['updated'] = nowMs();
        $s['__save'] = true;
        $s['__out'] = [200, ''];
        return $s;
    });
    $cur = withState(false, fn($s) => $s);
    if ($res[0] !== 200) out($res[0], ['error' => $res[1], 'state' => pub($cur)]);
    out(200, ['state' => pub($cur), 'me' => me($cur)]);
}

if (!$me['admin']) out(403, ['error' => 'Hanya Admin']);

if ($action === 'auth') {
    $pins = (array) ($b['pins'] ?? []);
    foreach ($pins as $n => $p) if ($p !== '' && !preg_match('/^\d{4,6}$/', (string) $p)) out(422, ['error' => "PIN $n harus 4–6 angka"]);
    $ap = (string) ($b['adminPin'] ?? '');
    if ($ap !== '' && !preg_match('/^\d{4,6}$/', $ap)) out(422, ['error' => 'PIN Admin harus 4–6 angka']);
    withState(true, function ($s) use ($pins, $ap, $b) {
        foreach ($pins as $n => $p) if ($p !== '' && in_array($n, $s['techs'], true)) $s['auth']['users'][$n] = password_hash((string) $p, PASSWORD_DEFAULT);
        if ($ap !== '') $s['auth']['admin'] = password_hash($ap, PASSWORD_DEFAULT);
        $s['auth']['dutyPerm'] = array_values(array_intersect($s['techs'], (array) ($b['dutyPerm'] ?? [])));
        $s['rev'] = (int) $s['rev'] + 1;
        $s['updated'] = nowMs();
        $s['__save'] = true;
        return $s;
    });
    $cur = withState(false, fn($s) => $s);
    out(200, ['state' => pub($cur), 'me' => me($cur)]);
}

if ($action === 'import') {
    $d = (array) ($b['state'] ?? []);
    if (!isset($d['items']) || !is_array($d['items']) || !isset($d['logs']) || !is_array($d['logs'])) out(422, ['error' => 'Format data tidak valid']);
    withState(true, function ($s) use ($d) {
        $ids = array_column($s['items'], 'id');
        $s['items'] = cleanItems($d['items'], $s['items'], true);
        $s['logs'] = cleanLogs($d['logs'], $ids);
        $seen = [];
        foreach ($s['logs'] as &$l) { if (isset($seen[$l['lid']])) $l['lid'] = newLid(); $seen[$l['lid']] = 1; }
        unset($l);
        if (isset($d['duty'])) $s['duty'] = array_values(array_intersect($s['techs'], (array) $d['duty']));
        $s['rev'] = (int) $s['rev'] + 1;
        $s['updated'] = nowMs();
        $s['sample'] = false;
        $s['__save'] = true;
        return $s;
    });
    $cur = withState(false, fn($s) => $s);
    out(200, ['state' => pub($cur), 'me' => me($cur)]);
}

out(404, ['error' => 'Aksi tidak dikenal']);
