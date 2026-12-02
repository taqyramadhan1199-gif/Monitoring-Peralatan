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

(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  let r = await fetch(BASE + '/'); check(r.status === 200 && (await r.text()).includes('js/app.js'), 'halaman utama terbuka');
  r = await fetch(BASE + '/css/style.css'); check(r.status === 200, 'file CSS tersedia');
  r = await fetch(BASE + '/js/app.js'); check(r.status === 200, 'file JavaScript tersedia');
  r = await fetch(BASE + '/vendor/jspdf.umd.min.js'); check(r.status === 200, 'pustaka PDF tersedia');
  r = await fetch(BASE + '/data/seed.json'); check(r.status === 404, 'folder data tidak bisa dibuka dari luar');
  r = await fetch(BASE + '/..%2Fserver.js'); check(r.status === 404, 'kode server tidak bisa dibuka');
  r = await fetch(BASE + '/api.php?action=state'); const st = await r.json(); check(st.state.items.length === 19, 'API mengirim 19 alat');
  check(!JSON.stringify(st).includes('scrypt$'), 'PIN tidak ikut terkirim ke browser');
  r = await post('save', {}); check(r.status === 401, 'simpan ditolak sebelum masuk');
  r = await post('login', { user: 'Admin', pin: '9999' }); check(r.status === 403, 'PIN salah ditolak');
  r = await post('login', { user: 'Admin', pin: '1234' }); check(r.status === 200, 'Admin bisa masuk');
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  r = await post('save', { rev: st.state.rev, items: st.state.items, logs: st.state.logs.concat([{ lid: 'uji' + Date.now().toString(36), t: Date.now(), id: 'awos', j: 'cek', from: 'ok', to: 'ok', note: 'Uji otomatis', by: 'Admin' }]), duty: st.state.duty }, cookie);
  check(r.status === 200 && (await r.json()).state.logs.some(l => l.note === 'Uji otomatis'), 'catatan log tersimpan');
  console.log('\nSemua uji lolos.');
})().catch(e => { console.error('\n' + e.message + '\n--- log server ---\n' + log); process.exitCode = 1; })
  .finally(() => { srv.kill(); fs.rmSync(dataDir, { recursive: true, force: true }); });
