// Membuat file laporan bulanan dari template asli:
//  - templates/laporan-peralatan.xlsx  (Daftar Peralatan Operasional)
//  - templates/laporan-awos.docx       (Daftar Peralatan Operasional AWOS Kat III)
// Isi kondisi diambil dari data dashboard; keterangan Jan–Nov 2026 dari laporan asli
// (templates/riwayat-laporan.json), bulan berikutnya ditambah kejadian dari log.
'use strict';
const fs = require('fs');
const path = require('path');
const { readZip, writeZip } = require('./zip');

const TPL = path.join(__dirname, '..', 'templates');
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const KOND = { ok: 'B', warn: 'R', mnt: 'R', down: 'RB' };
const PT_DOC = { mg: 'MetGarden', r09: 'Runway 09', r27: 'Runway 27' };
const PT_NAMA = { mg: 'Met Garden', r09: 'RWY 09', r27: 'RWY 27' };

// baris alat di template Excel: [baris pertama, jumlah baris blok]
const ROWS = {
  tbk: [9, 1], tbb: [10, 1], tmax: [11, 1], tmin: [12, 1], awss: [13, 1], barohg: [14, 1], bgraph: [15, 1], baro: [16, 1],
  hvas: [17, 2], arws: [19, 1], awos3: [20, 12], obs: [32, 1], hell: [33, 1], theo: [34, 1], cs: [35, 1], awsd: [36, 1],
  radar: [37, 6], nwp: [43, 1], cmss: [45, 1], aftn: [46, 1], dbdr: [47, 1], dplb: [49, 1], gsr: [51, 1], gss: [52, 3],
  inast: [55, 1], inih: [56, 1], inmr: [57, 1], apar: [58, 1],
};
const J_SKIP = new Set([22]); // J21:J22 digabung

let riwayat = null;
const RW = () => riwayat || (riwayat = JSON.parse(fs.readFileSync(path.join(TPL, 'riwayat-laporan.json'), 'utf8')));
const lastRwKey = k => Object.keys(RW().alat).filter(x => x <= k).sort().pop();

const xe = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const xt = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const wita = t => new Date(t + 8 * 36e5);
const tgl = t => { const d = wita(t); return `${String(d.getUTCDate()).padStart(2, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${d.getUTCFullYear()}`; };
function range(k) {
  const y = +k.slice(0, 4), m = +k.slice(5, 7);
  return { y, m, s: Date.parse(`${k}-01T00:00:00+08:00`), e: Date.parse(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01T00:00:00+08:00`) };
}
function statusAt(state, id, t) {
  const L = state.logs.filter(l => l.id === id).sort((a, b) => a.t - b.t);
  const pre = L.filter(l => l.t < t);
  if (pre.length) return pre[pre.length - 1].to;
  if (L.length) return L[0].from;
  const it = state.items.find(i => i.id === id); return it ? it.s : 'ok';
}
// kejadian penting dari log setelah periode laporan asli
function events(state, id, k) {
  const base = lastRwKey(k); if (!base || base === k) return [];
  const from = range(base).e, to = range(k).e;
  return state.logs.filter(l => l.id === id && l.t >= from && l.t < to && l.j !== 'cek').sort((a, b) => a.t - b.t)
    .map(l => `${l.pt ? PT_NAMA[l.pt] + ': ' : ''}${l.note} tgl ${tgl(l.t)}`);
}
function fileName(k, jenis) { const r = range(k); return `${jenis} - ${BLN[r.m - 1]} ${r.y}.${jenis.includes('AWOS') ? 'docx' : 'xlsx'}`; }

// ---------- Excel ----------
function setCell(xml, ref, val) {
  const row = +ref.replace(/\D/g, ''), col = ref.replace(/\d/g, '');
  const re = new RegExp(`<c r="${ref}"(?: [^>]*?)?(?:/>|>[\\s\\S]*?</c>)`);
  const m = re.exec(xml);
  const s = m ? ((/ s="(\d+)"/.exec(m[0]) || [])[1]) : null, sa = s ? ` s="${s}"` : '';
  const cell = val === '' || val == null ? `<c r="${ref}"${sa}/>`
    : typeof val === 'number' ? `<c r="${ref}"${sa}><v>${val}</v></c>`
      : `<c r="${ref}"${sa} t="inlineStr"><is><t xml:space="preserve">${xe(val)}</t></is></c>`;
  if (m) return xml.slice(0, m.index) + cell + xml.slice(m.index + m[0].length);
  const rm = new RegExp(`<row r="${row}"[^>]*?(?:/>|>([\\s\\S]*?)</row>)`).exec(xml);
  if (!rm) return xml;
  const colN = c => [...c].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
  let inner = rm[1] || '', at = inner.length, mm; const cre = /<c r="([A-Z]+)\d+"/g;
  while ((mm = cre.exec(inner))) if (colN(mm[1]) > colN(col)) { at = mm.index; break; }
  inner = inner.slice(0, at) + cell + inner.slice(at);
  const open = rm[0].replace(/\/>$/, '>').replace(/>[\s\S]*$/, '>');
  return xml.slice(0, rm.index) + open + inner + '</row>' + xml.slice(rm.index + rm[0].length);
}
function buildPeralatan(state, k, o) {
  const files = readZip(fs.readFileSync(path.join(TPL, 'laporan-peralatan.xlsx')));
  const f = files.find(x => x.name === 'xl/worksheets/sheet1.xml');
  let xml = f.data.toString('utf8');
  const r = range(k), rw = RW().alat[lastRwKey(k)] || {};
  xml = setCell(xml, 'C4', `BULAN : ${BLN[r.m - 1].toUpperCase()} ${r.y}`);
  for (const [id, [row, n]] of Object.entries(ROWS)) {
    const c = KOND[statusAt(state, id, r.e)] || 'B';
    xml = setCell(xml, 'F' + row, c === 'B' ? 1 : 0); xml = setCell(xml, 'G' + row, c === 'R' ? 1 : 0); xml = setCell(xml, 'H' + row, c === 'RB' ? 1 : 0);
    const slots = []; for (let q = row; q < row + n; q++) if (!J_SKIP.has(q)) slots.push(q);
    const lines = (rw[id] || []).concat(events(state, id, k));
    const fit = lines.length > slots.length ? lines.slice(0, slots.length - 1).concat([lines.slice(slots.length - 1).join('; ')]) : lines;
    slots.forEach((q, ix) => { xml = setCell(xml, 'J' + q, fit[ix] || ''); });
  }
  xml = setCell(xml, 'I65', o.teknisi || '');
  xml = setCell(xml, 'I66', o.nip ? `NIP. ${o.nip}` : 'NIP. ');
  f.data = Buffer.from(xml, 'utf8');
  // kotak teks tanggal & Kepala Stasiun
  const dr = files.find(x => x.name === 'xl/drawings/drawing1.xml');
  if (dr) {
    let d = dr.data.toString('utf8');
    d = d.replace(/<a:t>(\s*)\d{2} [A-Za-z]+ \d{4}<\/a:t>/, (m, sp) => `<a:t>${sp}${xt(fmtTglPanjang(o.tgl || Date.now()))}</a:t>`);
    if (o.kepala) d = d.replace('<a:t>Satria Topan Primadi, S.Si.</a:t>', `<a:t>${xt(o.kepala)}</a:t>`);
    if (o.nipKepala) d = d.replace('<a:t>198407162007011003</a:t>', `<a:t>${xt(o.nipKepala)}</a:t>`);
    dr.data = Buffer.from(d, 'utf8');
  }
  return { buf: writeZip(files), name: fileName(k, 'Laporan Peralatan'), type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
}

// ---------- Word ----------
const tRe = /<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g;
const ptext = x => [...x.matchAll(tRe)].map(m => m[1]).join('').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
function setTc(tc, text) {
  let first = true;
  if (/<w:t(?: [^>]*)?>/.test(tc)) return tc.replace(tRe, () => { const v = first ? xt(text) : ''; first = false; return `<w:t xml:space="preserve">${v}</w:t>`; });
  if (!text) return tc;
  const rpr = (/<w:pPr>[\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)[\s\S]*?<\/w:pPr>/.exec(tc) || [])[1] || '';
  return tc.replace('</w:p>', `<w:r>${rpr}<w:t xml:space="preserve">${xt(text)}</w:t></w:r></w:p>`);
}
// ganti teks di dalam paragraf walau terpecah ke beberapa run
function replaceInPara(p, from, to) {
  const ms = [...p.matchAll(tRe)]; const texts = ms.map(m => m[1]); const all = texts.join('');
  const at = all.indexOf(xt(from)); if (at < 0) return p;
  const end = at + xt(from).length; let pos = 0, si = -1, ei = -1, so = 0, eo = 0;
  texts.forEach((t, i) => { if (si < 0 && at < pos + t.length) { si = i; so = at - pos; } if (ei < 0 && end <= pos + t.length) { ei = i; eo = end - pos; } pos += t.length; });
  const nt = texts.slice(); nt[si] = texts[si].slice(0, so) + xt(to) + (si === ei ? texts[si].slice(eo) : '');
  for (let i = si + 1; i <= ei; i++) nt[i] = i === ei ? texts[i].slice(eo) : '';
  let k = 0; return p.replace(tRe, () => `<w:t xml:space="preserve">${nt[k++]}</w:t>`);
}
const fmtTglPanjang = t => { const d = wita(t); return `${String(d.getUTCDate()).padStart(2, '0')} ${BLN[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
function buildAwos(state, k, o) {
  const files = readZip(fs.readFileSync(path.join(TPL, 'laporan-awos.docx')));
  const f = files.find(x => x.name === 'word/document.xml');
  let xml = f.data.toString('utf8');
  const r = range(k), base = lastRwKey(k), rw = RW().awos[base] || { catatan: [], ket: {} }, own = base === k;
  const it = state.items.find(i => i.id === 'awos3') || { pts: [] };
  const P = Object.fromEntries((it.pts || []).map(p => [p.k, p]));
  const condAt = x => { const ks = Object.keys(x.h || {}).filter(q => q <= k).sort(); return ks.length ? x.h[ks[ks.length - 1]] : x.c || 'B'; };
  // tabel sensor
  let sec = null, idx = 0;
  xml = xml.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g, tr => {
    const t = ptext(tr);
    for (const [kk, lbl] of Object.entries(PT_DOC)) if (t.includes(lbl) && /Peralatan/.test(t)) { sec = kk; idx = 0; return tr; }
    const cells = tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || [];
    if (!sec || cells.length < 10 || !/^\d+\.?$/.test(ptext(cells[0]).trim())) return tr;
    const sn = P[sec] && P[sec].sensors[idx], i0 = idx++;
    if (!sn) return tr;
    const c = condAt(sn);
    const ket = own ? ((rw.ket[sec] || [])[i0] || '') : (sn.ket || '');
    const nc = cells.slice(); nc[5] = setTc(cells[5], c === 'B' ? '√' : '-'); nc[6] = setTc(cells[6], c === 'R' ? '√' : '-'); nc[7] = setTc(cells[7], c === 'RB' ? '√' : '-'); nc[9] = setTc(cells[9], ket);
    let out = tr, pos = 0; cells.forEach((cl, i) => { const at = out.indexOf(cl, pos); out = out.slice(0, at) + nc[i] + out.slice(at + cl.length); pos = at + nc[i].length; });
    return out;
  });
  // judul bulan, tanggal, penandatangan
  xml = xml.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, p => {
    const t = ptext(p);
    if (/^BULAN\s*:/.test(t.trim())) return replaceInPara(p, t.trim().replace(/^BULAN\s*:\s*/, ''), `${BLN[r.m - 1].toUpperCase()} ${r.y}`);
    if (/Gorontalo,\s*\d/.test(t)) { const m = /\d{2} \w+ \d{4}/.exec(t); return m ? replaceInPara(p, m[0], fmtTglPanjang(o.tgl || Date.now())) : p; }
    if (t.includes('Satria Topan Primadi, S.Si') && t.includes('Arinta Maharani Puspitasari, S.Tr.Inst')) { let q = p; if (o.kepala) q = replaceInPara(q, 'Satria Topan Primadi, S.Si', o.kepala); return replaceInPara(q, 'Arinta Maharani Puspitasari, S.Tr.Inst', o.teknisi || ''); }
    if (t.includes('198407162007011003') && t.includes('200201012025122001')) { let q = p; if (o.nipKepala) q = replaceInPara(q, '198407162007011003', o.nipKepala); return replaceInPara(q, '200201012025122001', o.nip || ''); }
    return p;
  });
  // daftar catatan
  const catatan = rw.catatan.concat(own ? [] : events(state, 'awos3', k));
  const paras = [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)];
  const ci = paras.findIndex(m => ptext(m[0]).trim() === 'Catatan:'), ki = paras.findIndex((m, i) => i > ci && /^Keterangan/.test(ptext(m[0]).trim()));
  if (ci >= 0 && ki > ci + 1) {
    const list = paras.slice(ci + 1, ki).filter(m => ptext(m[0]).trim());
    const s0 = list[0].index, e0 = list[list.length - 1].index + list[list.length - 1][0].length;
    const tplP = list[0][0], out = [];
    catatan.forEach((line, i) => { const src = (list[i] || list[list.length - 1] || { 0: tplP })[0]; out.push(replaceInPara(src, ptext(src), line)); });
    xml = xml.slice(0, s0) + out.join('') + xml.slice(e0);
  }
  f.data = Buffer.from(xml, 'utf8');
  return { buf: writeZip(files), name: fileName(k, 'Laporan AWOS Kat III'), type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
}

module.exports = { buildPeralatan, buildAwos };
