/**
 * Server Node.js — Dashboard Monitoring Operasional Peralatan
 * Stasiun Meteorologi Djalaluddin Gorontalo
 *
 * Tanpa paket tambahan (cukup Node.js 18+). Jalankan:  node server.js
 * Pengaturan lewat environment variable:
 *   PORT=3000  HOST=0.0.0.0  DATA_DIR=./data
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
// Di Railway, folder data otomatis memakai Volume (RAILWAY_VOLUME_MOUNT_PATH) agar data tidak hilang saat deploy ulang
const DATA_DIR = path.resolve(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, 'data'));
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const SEED_FILE = fs.existsSync(path.join(DATA_DIR, 'seed.json')) ? path.join(DATA_DIR, 'seed.json') : path.join(__dirname, 'data', 'seed.json');
const PUBLIC_DIR = path.join(__dirname, 'public'); // semua file tampilan (HTML, CSS, JS, ikon)
const PHOTO_DIR = path.join(DATA_DIR, 'photos');
const PHOTO_ID = /^[a-f0-9]{24}$/;
const MAKS_FOTO_LOG = 4;
const photoPath = (id, thumb) => path.join(PHOTO_DIR, id + (thumb ? '_t' : '') + '.jpg');
const PIN_ADMIN_AWAL = '1234';
const PIN_TEKNISI_AWAL = '0000';
const MAKS_LOG = 20000;
const SESI_JAM = 12;

const STATUS = ['ok', 'warn', 'down', 'mnt'];
const JENIS = ['cek', 'gangguan', 'kal', 'pm', 'cm'];

// ---------- PIN ----------
function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return `scrypt$${salt}$${h}`;
}
function verifyPin(pin, stored) {
  if (typeof stored !== 'string' || !stored.startsWith('scrypt$')) return false;
  const [, salt, h] = stored.split('$');
  const a = Buffer.from(h, 'hex');
  const b = crypto.scryptSync(String(pin), salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- Data ----------
let state = null;
function initState() {
  if (!fs.existsSync(SEED_FILE)) throw new Error('data/seed.json tidak ditemukan');
  const s = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
  s.auth = { admin: hashPin(PIN_ADMIN_AWAL), users: {}, dutyPerm: [] };
  (s.techs || []).forEach(n => { s.auth.users[n] = hashPin(PIN_TEKNISI_AWAL); });
  delete s.dutyPerm;
  return s;
}
function loadState() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(STATE_FILE)) {
    state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (ensureLids(state)) writeState();
    migrateData();
  } else {
    state = initState();
    ensureLids(state);
    writeState();
    console.log('File data baru dibuat dari seed.json (PIN Admin 1234, teknisi 0000 — segera ganti).');
  }
}
// Pembaruan daftar alat dari seed.json (dataVer lebih baru): PIN, teknisi on duty,
// data tabung gas, dan log setelah periode laporan tetap dipertahankan.
function migrateData() {
  let seed; try { seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8')); } catch (e) { return; }
  const nv = Number(seed.dataVer) || 1, cv = Number(state.dataVer) || 1;
  if (nv <= cv) return;
  const bak = path.join(DATA_DIR, `state.sebelum-dataVer${nv}.json`);
  fs.copyFileSync(STATE_FILE, bak);
  const oldItems = Object.fromEntries((state.items || []).map(i => [i.id, i]));
  const items = seed.items.map(i => {
    const o = oldItems[i.id];
    if (i.id === 'h2' && o) return { ...i, s: o.s, note: o.note, t: o.t, by: o.by, inst: o.inst, full: o.full, empty: o.empty, ...(o.psi != null ? { psi: o.psi } : {}) };
    return { ...i };
  });
  const ids = new Set(items.map(i => i.id));
  const lastSeed = Number(seed.periodEnd) || Math.max(0, ...seed.logs.map(l => l.t)); // akhir periode laporan
  const keep = (state.logs || []).filter(l => l.t > lastSeed && ids.has(l.id) && l.id !== 'h2');
  if (seed.dropCek) { // pengecekan rutin dihapus dari log; perubahan status tetap disimpan dengan jenis lain
    for (let k = keep.length - 1; k >= 0; k--) { const l = keep[k]; if (l.j !== 'cek') continue; if (l.from === l.to) keep.splice(k, 1); else l.j = l.to === 'ok' ? 'cm' : l.to === 'mnt' ? 'pm' : 'gangguan'; }
  }
  // status terbaru alat mengikuti log yang dipertahankan
  keep.slice().sort((a, b) => a.t - b.t).forEach(l => { const it = items.find(i => i.id === l.id); if (it && l.t >= it.t) { it.s = l.to; it.t = l.t; it.by = l.by; } });
  state.items = items;
  state.logs = seed.logs.map(l => ({ ...l })).concat(keep);
  state.dataVer = nv; state.sample = false;
  state.rev = Number(state.rev) + 1; state.updated = nowMs();
  writeState();
  console.log(`Daftar alat & log diperbarui ke dataVer ${nv} (${items.length} alat, ${state.logs.length} log). Cadangan: ${bak}`);
}
function writeState() {
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state));
  if (fs.existsSync(STATE_FILE)) fs.copyFileSync(STATE_FILE, path.join(DATA_DIR, 'state.backup.json'));
  fs.renameSync(tmp, STATE_FILE); // atomik: tidak ada file setengah tertulis
}
const pub = s => { const p = { ...s, dutyPerm: (s.auth && s.auth.dutyPerm) || [] }; delete p.auth; delete p.trash; return p; };
const LID = /^[a-z0-9]{6,40}$/;
const newLid = () => Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
function ensureLids(s) { let ch = false; (s.logs || []).forEach(l => { if (!LID.test(l.lid || '')) { l.lid = newLid(); ch = true; } }); if (!Array.isArray(s.trash)) { s.trash = []; ch = true; } return ch; }
const nowMs = () => Date.now();
const str = (v, max) => [...String(v == null ? '' : v).trim()].slice(0, max).join('');
const int0 = (v, max) => Math.max(0, Math.min(max, parseInt(v, 10) || 0));

function cleanItems(input, old, allowMeta) {
  const byId = {};
  (Array.isArray(input) ? input : []).forEach(i => { if (i && i.id != null) byId[String(i.id)] = i; });
  return old.map(o => {
    const i = byId[o.id] || o;
    const n = { ...o };
    n.s = STATUS.includes(i.s) ? i.s : o.s;
    n.note = str(i.note, 500);
    n.by = str(i.by, 150);
    n.t = Number.isFinite(+i.t) ? Math.trunc(+i.t) : o.t;
    if (o.id === 'h2') { n.inst = int0(i.inst, 99); n.full = int0(i.full, 99); n.empty = int0(i.empty, 99); const ps = i.psi === '' || i.psi == null ? null : Number(i.psi); if (ps != null && Number.isFinite(ps)) n.psi = Math.round(Math.max(0, Math.min(10000, ps)) * 10) / 10; else delete n.psi; }
    if (Array.isArray(o.pts)) n.pts = cleanPts(i.pts, o.pts);
    if (allowMeta) { n.n = str(i.n != null ? i.n : o.n, 80); n.d = str(i.d != null ? i.d : o.d, 120); }
    return n;
  });
}
function cleanPh(ph) {
  return [...new Set((Array.isArray(ph) ? ph : []).map(String))].filter(id => PHOTO_ID.test(id) && fs.existsSync(photoPath(id))).slice(0, MAKS_FOTO_LOG);
}
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
// titik pemasangan (mis. AWOS: Met Garden / RWY 09 / RWY 27) — hanya untuk alat yang punya titik
function ptOf(id, pt) {
  const it = state && state.items.find(i => i.id === id);
  return it && Array.isArray(it.pts) && it.pts.some(p => p.k === pt) ? String(pt) : null;
}
const KOND = ['B', 'R', 'RB'];
function ymWita(t) { return new Date(t + 8 * 36e5).toISOString().slice(0, 7); }
function cleanPts(inp, old) {
  // struktur titik/sensor tetap dari server; yang boleh diubah hanya kondisi & keterangan sensor
  const ym = ymWita(nowMs());
  return old.map((p, pi) => ({ ...p, sensors: p.sensors.map((x, xi) => {
    const ix = inp && inp[pi] && Array.isArray(inp[pi].sensors) ? inp[pi].sensors[xi] : null;
    const c = ix && KOND.includes(ix.c) ? ix.c : x.c;
    const n = { ...x, h: { ...(x.h || {}) }, c, ket: ix && ix.ket != null ? str(ix.ket, 200) : x.ket };
    if (c !== x.c) n.h[ym] = c;
    return n;
  }) }));
}
function cleanLogs(input, ids) {
  return (Array.isArray(input) ? input : []).slice(-MAKS_LOG)
    .filter(l => l && ids.includes(l.id) && l.id !== 'h2') // tabung gas tidak masuk log
    .map(l => ({
      lid: LID.test(String(l.lid || '')) ? String(l.lid) : newLid(),
      t: Math.trunc(+l.t || 0), id: l.id,
      j: JENIS.includes(l.j) ? l.j : 'cek',
      from: STATUS.includes(l.from) ? l.from : 'ok',
      to: STATUS.includes(l.to) ? l.to : 'ok',
      note: str(l.note, 500), by: str(l.by, 150),
      ...(ptOf(l.id, l.pt) ? { pt: String(l.pt) } : {}),
      ...(cleanPh(l.ph).length ? { ph: cleanPh(l.ph) } : {}),
      ...(l.ed && typeof l.ed === 'object' ? { ed: { n: str(l.ed.n, 80), t: Math.trunc(+l.ed.t || 0) } } : {}),
    }));
}

// ---------- Sesi ----------
const sessions = new Map(); // sid -> {user, admin, exp}
const fails = new Map();    // ip -> [waktu gagal]
function getSession(req) {
  const m = /(?:^|;\s*)STAMETOPS=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  if (!m) return null;
  const s = sessions.get(m[1]);
  if (!s || s.exp < Date.now()) { sessions.delete(m[1]); return null; }
  s.exp = Date.now() + SESI_JAM * 3600e3;
  return { sid: m[1], ...s };
}
function me(sess) {
  if (!sess) return null;
  if (!sess.admin && !(state.auth.users || {})[sess.user]) return null;
  return { n: sess.user, admin: !!sess.admin, canDuty: !!sess.admin || state.auth.dutyPerm.includes(sess.user) };
}
setInterval(() => { const t = Date.now(); for (const [k, v] of sessions) if (v.exp < t) sessions.delete(k); }, 3600e3).unref();

// ---------- HTTP ----------
function send(res, code, body, extra = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 8e6) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { const b = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); resolve(b && typeof b === 'object' ? b : {}); } catch { resolve({}); } });
    req.on('error', reject);
  });
}
const secure = req => req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
const cookie = (req, v, maxAge) => `STAMETOPS=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure(req) ? '; Secure' : ''}`;

async function handleApi(req, res, action) {
  if (action === 'state' && req.method === 'GET') return send(res, 200, { state: pub(state), me: me(getSession(req)) });
  if (action === 'report' && req.method === 'GET') {
    // laporan bulanan sesuai template asli — boleh diunduh semua pengguna
    const u = new URL(req.url, 'http://x'), q = k => str(u.searchParams.get(k), 120);
    const bulan = q('bulan'), now = ymWita(nowMs());
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan) || bulan < '2026-01' || bulan > now) return send(res, 422, { error: 'Bulan laporan tidak valid' });
    const o = { teknisi: q('teknisi'), nip: q('nip').replace(/[^\d ]/g, ''), kepala: q('kepala'), nipKepala: q('nipkepala').replace(/[^\d ]/g, '') };
    const tg = Date.parse(q('tgl') + 'T12:00:00+08:00'); if (Number.isFinite(tg)) o.tgl = tg;
    try {
      let laporan; try { laporan = require('./lib/laporan'); } catch (e) { return send(res, 500, { error: 'Folder lib/ atau templates/ belum disalin ke server' }); }
      const r = q('jenis') === 'awos' ? laporan.buildAwos(state, bulan, o) : laporan.buildPeralatan(state, bulan, o);
      res.writeHead(200, { 'Content-Type': r.type, 'Content-Length': r.buf.length, 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="laporan.${r.name.split('.').pop()}"; filename*=UTF-8''${encodeURIComponent(r.name)}` });
      return res.end(r.buf);
    } catch (e) { console.error('Gagal membuat laporan:', e); return send(res, 500, { error: 'Gagal membuat laporan' }); }
  }
  if (action === 'photo' && req.method === 'GET') {
    // foto hanya untuk Admin dan teknisi yang sudah masuk
    if (!me(getSession(req))) return send(res, 401, { error: 'Silakan masuk untuk melihat foto' });
    const u = new URL(req.url, 'http://x'), id = u.searchParams.get('id') || '';
    if (!PHOTO_ID.test(id)) return send(res, 404, { error: 'Foto tidak ditemukan' });
    let f = photoPath(id, u.searchParams.get('s') === 't');
    if (!fs.existsSync(f)) f = photoPath(id, false);
    if (!fs.existsSync(f)) return send(res, 404, { error: 'Foto tidak ditemukan' });
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=604800', 'X-Content-Type-Options': 'nosniff' });
    return fs.createReadStream(f).pipe(res);
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Metode tidak diizinkan' });
  if (req.headers['x-requested-with'] !== 'stamet') return send(res, 400, { error: 'Permintaan tidak valid' });
  if (action === 'upload') {
    if (!me(getSession(req))) return send(res, 401, { error: 'Silakan masuk terlebih dahulu' });
    const u = new URL(req.url, 'http://x'), forId = u.searchParams.get('thumb');
    if (forId && !PHOTO_ID.test(forId)) return send(res, 422, { error: 'Foto tidak valid' });
    let buf;
    try { buf = await readRaw(req, forId ? 600e3 : 5e6); } catch { return send(res, 413, { error: 'Ukuran foto terlalu besar' }); }
    if (buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return send(res, 415, { error: 'File harus berupa gambar JPEG' });
    fs.mkdirSync(PHOTO_DIR, { recursive: true });
    if (forId) {
      if (!fs.existsSync(photoPath(forId))) return send(res, 404, { error: 'Foto utama tidak ditemukan' });
      fs.writeFileSync(photoPath(forId, true), buf);
      return send(res, 200, { id: forId });
    }
    const id = crypto.randomBytes(12).toString('hex');
    fs.writeFileSync(photoPath(id), buf);
    return send(res, 200, { id });
  }
  let b;
  try { b = await readBody(req); } catch { return send(res, 413, { error: 'Data terlalu besar' }); }

  if (action === 'login') {
    // di belakang Cloudflare Tunnel / proxy, alamat asli pengguna ada di header
    const remote = req.socket.remoteAddress || '?';
    const local = !!(process.env.TRUST_PROXY || process.env.RAILWAY_PROJECT_ID) || /^(127\.|::1$|::ffff:127\.)/.test(remote);
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
    const ip = (local && (req.headers['cf-connecting-ip'] || req.headers['x-real-ip'] || xff[xff.length - 1])) || remote;
    const f = (fails.get(ip) || []).filter(t => t > Date.now() - 300e3);
    if (f.length >= 5) return send(res, 429, { error: 'Terlalu banyak percobaan. Coba lagi 5 menit lagi.' });
    const user = str(b.user, 80);
    const hash = user === 'Admin' ? state.auth.admin : (state.auth.users || {})[user];
    if (!hash || !verifyPin(b.pin, hash)) {
      f.push(Date.now()); fails.set(ip, f);
      await new Promise(r => setTimeout(r, 600));
      return send(res, 403, { error: 'PIN salah' });
    }
    fails.delete(ip);
    const old = getSession(req); if (old) sessions.delete(old.sid);
    const sid = crypto.randomBytes(32).toString('hex');
    sessions.set(sid, { user, admin: user === 'Admin', exp: Date.now() + SESI_JAM * 3600e3 });
    return send(res, 200, { me: me({ user, admin: user === 'Admin' }) }, { 'Set-Cookie': cookie(req, sid, SESI_JAM * 3600) });
  }
  if (action === 'logout') {
    const s = getSession(req); if (s) sessions.delete(s.sid);
    return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, '', 0) });
  }

  const m = me(getSession(req));
  if (!m) return send(res, 401, { error: 'Silakan masuk terlebih dahulu' });

  if (action === 'save') {
    if (Number(b.rev) !== Number(state.rev)) return send(res, 409, { error: 'Data sudah diubah pengguna lain', state: pub(state) });
    const ids = state.items.map(i => i.id);
    const duty = state.techs.filter(n => (Array.isArray(b.duty) ? b.duty : []).includes(n));
    const dutyChanged = JSON.stringify(duty) !== JSON.stringify(state.duty || []);
    if (dutyChanged && !m.canDuty) return send(res, 403, { error: 'Tidak punya izin mengubah teknisi on duty', state: pub(state) });
    state.items = cleanItems(b.items, state.items, false);
    // log tambah-saja: catatan lama tidak bisa dihapus/diubah lewat simpan biasa
    const have = new Set(state.logs.concat(state.trash).map(l => l.lid));
    const fresh = (Array.isArray(b.logs) ? b.logs : []).filter(l => l && LID.test(String(l.lid || '')) && !have.has(l.lid));
    cleanLogs(fresh, ids).forEach(l => { delete l.ed; state.logs.push(l); have.add(l.lid); });
    state.logs = state.logs.slice(-MAKS_LOG);
    if (dutyChanged) { state.duty = duty; state.dutyBy = { n: m.n, t: nowMs() }; }
    state.rev = Number(state.rev) + 1; state.updated = nowMs(); state.sample = false;
    writeState();
    return send(res, 200, { state: pub(state), me: m });
  }

  if (action === 'logEdit' || action === 'logDelete') {
    const idx = state.logs.findIndex(l => l.lid === String(b.lid || ''));
    if (idx < 0) return send(res, 404, { error: 'Catatan tidak ditemukan (mungkin sudah dihapus)', state: pub(state) });
    const l = state.logs[idx];
    const own = String(l.by || '').split(',').map(s => s.trim()).includes(m.n);
    if (!m.admin && !own) return send(res, 403, { error: 'Hanya Admin atau petugas yang tercatat yang boleh mengubah catatan ini', state: pub(state) });
    if (action === 'logDelete') {
      state.logs.splice(idx, 1);
      state.trash.push({ ...l, del: { n: m.n, t: nowMs() } });
      state.trash = state.trash.slice(-1000);
    } else {
      const note = str(b.note, 500);
      if (!note) return send(res, 422, { error: 'Keterangan tidak boleh kosong' });
      const by = str(b.by, 150);
      if (!by) return send(res, 422, { error: 'Pilih minimal 1 petugas' });
      if (state.items.some(i => i.id === b.id && i.id !== 'h2')) l.id = b.id;
      { const pt = ptOf(l.id, b.pt); if (pt) l.pt = pt; else delete l.pt; }
      l.j = JENIS.includes(b.j) ? b.j : l.j;
      l.note = note; l.by = by;
      if (Number.isFinite(+b.t) && +b.t > 0) l.t = Math.trunc(+b.t);
      if (Array.isArray(b.ph)) { const ph = cleanPh(b.ph); if (ph.length) l.ph = ph; else delete l.ph; }
      l.ed = { n: m.n, t: nowMs() };
    }
    state.rev = Number(state.rev) + 1; state.updated = nowMs();
    writeState();
    return send(res, 200, { state: pub(state), me: m });
  }

  if (!m.admin) return send(res, 403, { error: 'Hanya Admin' });

  if (action === 'auth') {
    const pins = b.pins && typeof b.pins === 'object' ? b.pins : {};
    for (const [n, p] of Object.entries(pins)) if (p !== '' && !/^\d{4,6}$/.test(String(p))) return send(res, 422, { error: `PIN ${n} harus 4–6 angka` });
    const ap = String(b.adminPin || '');
    if (ap && !/^\d{4,6}$/.test(ap)) return send(res, 422, { error: 'PIN Admin harus 4–6 angka' });
    for (const [n, p] of Object.entries(pins)) if (p !== '' && state.techs.includes(n)) state.auth.users[n] = hashPin(p);
    if (ap) state.auth.admin = hashPin(ap);
    state.auth.dutyPerm = state.techs.filter(n => (Array.isArray(b.dutyPerm) ? b.dutyPerm : []).includes(n));
    state.rev = Number(state.rev) + 1; state.updated = nowMs();
    writeState();
    return send(res, 200, { state: pub(state), me: me(getSession(req)) });
  }

  if (action === 'import') {
    const d = b.state || {};
    if (!Array.isArray(d.items) || !Array.isArray(d.logs)) return send(res, 422, { error: 'Format data tidak valid' });
    const ids = state.items.map(i => i.id);
    state.items = cleanItems(d.items, state.items, true);
    state.logs = cleanLogs(d.logs, ids);
    { const seen = new Set(); state.logs.forEach(l => { if (seen.has(l.lid)) l.lid = newLid(); seen.add(l.lid); }); }
    if (Array.isArray(d.duty)) state.duty = state.techs.filter(n => d.duty.includes(n));
    state.rev = Number(state.rev) + 1; state.updated = nowMs(); state.sample = false;
    writeState();
    return send(res, 200, { state: pub(state), me: m });
  }
  return send(res, 404, { error: 'Aksi tidak dikenal' });
}

// ---------- File tampilan (folder public) ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
function serveStatic(req, res, p) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  let rel;
  try { rel = decodeURIComponent(p); } catch { return false; }
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel === '/apple-touch-icon.png') rel = '/icons/apple-touch-icon.png';
  if (rel === '/favicon.ico') rel = '/icons/icon-192.png';
  const f = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!f.startsWith(PUBLIC_DIR + path.sep)) return false; // cegah akses ke luar folder public
  const ext = path.extname(f).toLowerCase();
  if (!MIME[ext] || !fs.existsSync(f) || !fs.statSync(f).isFile()) return false;
  // html/js/css selalu dicek ulang ke server (pakai ETag) agar browser tidak memakai versi lama setelah update
  const st = fs.statSync(f), etag = `"${st.size.toString(36)}-${Math.trunc(st.mtimeMs).toString(36)}"`;
  const noCache = ['.html', '.js', '.css', '.webmanifest'].includes(ext);
  const hd = { 'Content-Type': MIME[ext], 'Cache-Control': noCache ? 'no-cache' : 'public, max-age=86400', ETag: etag, 'X-Content-Type-Options': 'nosniff', ...(ext === '.html' ? { 'X-Frame-Options': 'SAMEORIGIN' } : {}) };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, hd); res.end(); return true; }
  res.writeHead(200, hd);
  if (req.method === 'HEAD') { res.end(); return true; }
  fs.createReadStream(f).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    if (p === '/api.php' || p === '/api') return await handleApi(req, res, url.searchParams.get('action') || 'state');
    if (serveStatic(req, res, p)) return;
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Tidak ditemukan'); // folder data dan file lain tidak pernah disajikan
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: 'Kesalahan server' });
  }
});

loadState();
server.listen(PORT, HOST, () => {
  console.log(`Dashboard berjalan di http://localhost:${PORT}`);
  const nets = require('os').networkInterfaces();
  Object.values(nets).flat().filter(n => n && n.family === 'IPv4' && !n.internal)
    .forEach(n => console.log(`Dari komputer lain di jaringan: http://${n.address}:${PORT}`));
});
