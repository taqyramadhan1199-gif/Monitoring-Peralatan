// Uji cepat: menyalakan server di folder data sementara lalu mengecek fungsi utama.
// Jalankan: npm test
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3999;
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stamet-test-'));
fs.copyFileSync(path.join(__dirname, '..', 'data', 'seed.json'), path.join(dataDir, 'seed.json'));

const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, HOST: '127.0.0.1', DATA_DIR: dataDir }, stdio: 'pipe' });
let log = ''; srv.stdout.on('data', d => (log += d)); srv.stderr.on('data', d => (log += d));

const post = (action, body, cookie) => fetch(`${BASE}/api.php?action=${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'stamet', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
const check = (ok, msg) => { if (!ok) throw new Error('GAGAL: ' + msg); console.log('  ✓ ' + msg); };

async function migrationTest() {
  // data lama (19 alat) + PIN yang sudah diganti + log Desember → harus diperbarui tanpa kehilangan PIN
  const crypto = require('crypto');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stamet-mig-'));
  fs.copyFileSync(path.join(__dirname, '..', 'data', 'seed.json'), path.join(dir, 'seed.json'));
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, 'state-lama.fixture.json'), 'utf8'));
  const salt = crypto.randomBytes(16).toString('hex');
  old.auth = { admin: 'scrypt$' + salt + '$' + crypto.scryptSync('5678', salt, 32).toString('hex'), users: {}, dutyPerm: [] };
  old.trash = [];
  old.items.find(i => i.id === 'h2').full = 7;
  old.logs.push({ lid: 'desembercek', t: Date.parse('2026-12-02T09:00:00+08:00'), id: 'radar', j: 'cek', from: 'ok', to: 'ok', note: 'Cek rutin', by: 'Taqy' });
  old.logs.push({ lid: 'desember01', t: Date.parse('2026-12-02T08:00:00+08:00'), id: 'radar', j: 'cm', from: 'ok', to: 'ok', note: 'CM Desember', by: 'Taqy' });
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(old));
  const P2 = PORT + 1, B2 = `http://127.0.0.1:${P2}`;
  const s2 = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: P2, HOST: '127.0.0.1', DATA_DIR: dir }, stdio: 'pipe' });
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(B2 + '/'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
    const st = (await (await fetch(B2 + '/api.php?action=state')).json()).state;
    check(st.items.length === 30 && st.items.find(i => i.id === 'h2').full === 7, 'pembaruan data lama: 30 alat, data tabung gas tetap');
    check(st.logs.some(l => l.lid === 'desember01') && st.logs.length === 25 && st.logs.some(l => l.lid === 'desembercek'), 'log setelah periode laporan tetap disimpan');
    const r = await fetch(B2 + '/api.php?action=login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'stamet' }, body: JSON.stringify({ user: 'Admin', pin: '5678' }) });
    check(r.status === 200, 'PIN lama tetap berlaku setelah pembaruan');
    check(fs.readdirSync(dir).some(f => f.startsWith('state.sebelum-dataVer')), 'cadangan data lama dibuat');
  } finally { s2.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
}

(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  let r = await fetch(BASE + '/'); check(r.status === 200 && (await r.text()).includes('js/app.js'), 'halaman utama terbuka');
  r = await fetch(BASE + '/css/style.css'); check(r.status === 200, 'file CSS tersedia');
  r = await fetch(BASE + '/js/app.js'); check(r.status === 200, 'file JavaScript tersedia');
  r = await fetch(BASE + '/js/app.js?v=uji'); const et = r.headers.get('etag');
  check(r.status === 200 && r.headers.get('cache-control') === 'no-cache' && et, 'JavaScript selalu dicek ulang (tidak memakai versi lama)');
  r = await fetch(BASE + '/js/app.js', { headers: { 'If-None-Match': et } }); check(r.status === 304, 'file yang belum berubah tidak diunduh ulang');
  r = await fetch(BASE + '/vendor/jspdf.umd.min.js'); check(r.status === 200, 'pustaka PDF tersedia');
  r = await fetch(BASE + '/data/seed.json'); check(r.status === 404, 'folder data tidak bisa dibuka dari luar');
  r = await fetch(BASE + '/..%2Fserver.js'); check(r.status === 404, 'kode server tidak bisa dibuka');
  r = await fetch(BASE + '/api.php?action=state'); const st = await r.json(); check(st.state.items.length === 30, 'API mengirim 30 alat sesuai laporan');
  check(st.state.items.some(i => i.id === 'awos3') && st.state.items.some(i => i.id === 'awos1'), 'AWOS Kategori III dan Kategori I terpisah');
  check(st.state.logs.length === 23 && !st.state.logs.some(l => l.id === 'h2'), 'log Jan–Nov 2026 termuat, tabung gas tidak masuk log');
  { const a = st.state.items.find(i => i.id === 'awos3'); check(a.pts.map(p => p.n).join() === 'Met Garden,RWY 27,RWY 09' && a.pts[0].sensors.length === 12 && a.pts[2].sensors.length === 9, 'AWOS Kat III punya 3 titik dengan daftar sensornya');
    check(st.state.logs.filter(l => l.id === 'awos3' && l.pt === 'r09').length === 4 && !st.state.logs.some(l => l.j === 'cek'), 'log AWOS tercatat per titik, tanpa pengecekan rutin'); }
  { const { readZip } = require('../lib/zip');
    let rr = await fetch(BASE + '/api.php?action=report&jenis=peralatan&bulan=2026-08&teknisi=Arinta&nip=200201012025122001&tgl=2026-09-03');
    let z = readZip(Buffer.from(await rr.arrayBuffer())), sh = z.find(f => f.name === 'xl/worksheets/sheet1.xml').data.toString();
    check(rr.status === 200 && sh.includes('BULAN : AGUSTUS 2026') && /<c r="H19"[^>]*><v>1<\/v>/.test(sh), 'laporan peralatan Excel bisa diunduh tanpa masuk (ARWS RB di Agustus)');
    rr = await fetch(BASE + '/api.php?action=report&jenis=awos&bulan=2026-03&teknisi=Ragil%20Ellang%20Sakti&nip=199910172023021004&tgl=2026-04-03');
    z = readZip(Buffer.from(await rr.arrayBuffer())); const dx = z.find(f => f.name === 'word/document.xml').data.toString();
    check(rr.status === 200 && dx.includes('MARET 2026') && dx.includes('Ragil Ellang Sakti') && !dx.includes('<w:drawing>'), 'laporan AWOS Kat III Word bisa diunduh, tanpa gambar tanda tangan');
    rr = await fetch(BASE + '/api.php?action=report&jenis=awos&bulan=2099-01'); check(rr.status === 422, 'bulan laporan yang tidak valid ditolak'); }
  check(!JSON.stringify(st).includes('scrypt$'), 'PIN tidak ikut terkirim ke browser');
  r = await post('save', {}); check(r.status === 401, 'simpan ditolak sebelum masuk');
  r = await post('login', { user: 'Admin', pin: '9999' }); check(r.status === 403, 'PIN salah ditolak');
  r = await post('login', { user: 'Admin', pin: '1234' }); check(r.status === 200, 'Admin bisa masuk');
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  r = await post('save', { rev: st.state.rev, items: st.state.items, logs: st.state.logs.concat([{ lid: 'uji' + Date.now().toString(36), t: Date.now(), id: 'awos3', j: 'cm', from: 'ok', to: 'ok', note: 'Uji otomatis', by: 'Admin' }]), duty: st.state.duty }, cookie);
  const sv = await r.json();
  check(r.status === 200 && sv.state.logs.some(l => l.note === 'Uji otomatis'), 'catatan log tersimpan');
  r = await post('save', { rev: sv.state.rev, items: sv.state.items, logs: sv.state.logs.concat([{ lid: 'ujih2' + Date.now().toString(36), t: Date.now(), id: 'h2', j: 'cek', from: 'ok', to: 'ok', note: 'Uji tabung', by: 'Admin' }]), duty: sv.state.duty }, cookie);
  check(r.status === 200 && !(await r.json()).state.logs.some(l => l.id === 'h2'), 'catatan tabung gas ditolak masuk log');
  { const items = JSON.parse(JSON.stringify(sv.state.items)); const a = items.find(i => i.id === 'awos3'); a.pts[1].sensors[2].c = 'R'; a.pts[1].sensors.push({ n: 'Sensor palsu', c: 'B' });
    const cur = (await (await fetch(BASE + '/api.php?action=state')).json()).state;
    r = await post('save', { rev: cur.rev, items, logs: cur.logs, duty: cur.duty }, cookie); const a2 = (await r.json()).state.items.find(i => i.id === 'awos3');
    check(a2.pts[1].sensors[2].c === 'R' && a2.pts[1].sensors.length === 9, 'kondisi sensor bisa diubah, daftar sensor tidak bisa ditambah sembarangan'); }
  await migrationTest();
  console.log('\nSemua uji lolos.');
})().catch(e => { console.error('\n' + e.message + '\n--- log server ---\n' + log); process.exitCode = 1; })
  .finally(() => { srv.kill(); fs.rmSync(dataDir, { recursive: true, force: true }); });
