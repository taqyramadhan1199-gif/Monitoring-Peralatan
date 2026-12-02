// Logika tampilan Dashboard Monitoring Operasional Peralatan
// Data diambil dari server lewat API (/api.php?action=...)
{
const $=s=>document.querySelector(s);
const ST={ok:['Normal','var(--ok)'],warn:['Gangguan','var(--warn)'],down:['Rusak / Off','var(--down)'],mnt:['Pemeliharaan','var(--mnt)']};
const GR={utama:['Peralatan Otomatis Utama','AWOS, AWS & radar cuaca','Otomatis'],konv:['Peralatan Konvensional Utama','Taman alat, observasi manual & pengolahan data','Konvensional'],dukung:['Peralatan Penunjang','Komunikasi, display, genset, internet & gas hidrogen','Penunjang']};
let grOpen={};
const NOLOG=new Set(['h2']);const LI=()=>S.items.filter(i=>!NOLOG.has(i.id));
const LS='stamet-djalaluddin-ops-v1';
const JN={cek:['Pengecekan','var(--blue2)'],gangguan:['Gangguan','var(--down)'],kal:['Kalibrasi','#8b6fd6'],pm:['Preventive Maintenance','var(--ok)'],cm:['Corrective Maintenance','var(--warn)']};
const BLN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'],HARI=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
let jenF='all',dayF='',calY=0,calM=0,lastDay='';
let S={rev:0,updated:0,items:[],logs:[],techs:[],duty:[],dutyPerm:[]},ready=false,op=false,me=null,filt='all',q='',logF='all',timer=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(t,o)=>new Intl.DateTimeFormat('id-ID',Object.assign({timeZone:'Asia/Makassar'},o)).format(t);
const fDM=t=>fmt(t,{day:'numeric',month:'short'});
const fT=t=>fmt(t,{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:false})+' WITA';
const toInp=t=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(t).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}T${p.hour==='24'?'00':p.hour}:${p.minute}`};
const fromInp=v=>{const t=Date.parse(v+':00+08:00');return isNaN(t)?Date.now():t};
const ago=t=>{const m=Math.round((Date.now()-t)/6e4);return m<60?m+' mnt lalu':m<1440?Math.round(m/60)+' jam lalu':Math.round(m/1440)+' hari lalu'};
const toast=m=>{const e=$('#toast');e.textContent=m;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),3200)};
const byId=id=>S.items.find(i=>i.id===id);
const PSI_MIN=300; // batas peringatan tekanan tabung terpasang (psi)
const psiTxt=v=>v==null||v===''?'':(+v).toLocaleString('id-ID',{maximumFractionDigits:1})+' psi';
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const canEditLog=l=>!!me&&(me.admin||String(l.by||'').split(',').map(s=>s.trim()).includes(me.n));
const canDuty=()=>!!me&&(me.admin||(S.dutyPerm||[]).includes(me.n));
const API='api.php';
async function api(action,body){try{const o=body===undefined?{method:'GET',credentials:'same-origin',cache:'no-store'}:{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'stamet'},body:JSON.stringify(body)};const res=await fetch(API+'?action='+action,o);let data={};try{data=await res.json()}catch(_){}return{ok:res.ok,status:res.status,data}}catch(_){return{ok:false,status:0,data:{error:'Server tidak terjangkau'}}}}
function applyServer(d){if(d.state)S=d.state;if('me' in d){me=d.me;op=!!me}ready=true;renderAll()}
let offline=false;
async function reload(quiet){const r=await api('state');if(r.ok){if(offline)toast('Terhubung kembali ke server');offline=false;const busy=document.querySelector('dialog[open]');if(!busy||!ready)applyServer(r.data)}else{if(!ready)$('#headline').textContent='Gagal memuat data dari server ('+(r.data.error||r.status)+')';else if(!offline&&!quiet)toast('Server tidak terjangkau — data belum diperbarui');offline=true}return r}
function copyText(t){if(navigator.clipboard&&window.isSecureContext)return navigator.clipboard.writeText(t);return new Promise((ok,no)=>{const a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();try{document.execCommand('copy')?ok():no()}catch(e){no(e)}a.remove()})}
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
function logCSV(){return logCSVof(S.logs.slice().sort((a,b)=>b.t-a.t),true)}
function logCSVof(L,foto){const H=['No','Waktu (WITA)','Alat','Jenis','Dari','Ke','Keterangan','Petugas'].concat(foto?['Jumlah Foto','Tautan Foto (perlu masuk)']:[]);
 return [H].concat(L.map((l,k)=>[k+1,toInp(l.t).replace('T',' '),lName(l),jn(l)[0],ST[l.from][0],ST[l.to][0],l.note,l.by].concat(foto?[(l.ph||[]).length,(l.ph||[]).map(id=>new URL(phUrl(id),location.href).href).join(' | ')]:[]))).map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n')}
const MAXPH=4;
const phUrl=(id,t)=>API+'?action=photo&id='+encodeURIComponent(id)+(t?'&s=t':'');
let phCur=[],phBusy=0,expBusy=false;
const loadImg=u=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('Gambar tidak bisa dibaca'));i.src=u});
async function shrink(blob,max,q,asUrl){const u=URL.createObjectURL(blob);try{const img=await loadImg(u);const s=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*s));c.height=Math.max(1,Math.round(img.naturalHeight*s));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
 if(asUrl)return{url:c.toDataURL('image/jpeg',q),w:c.width,h:c.height};return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('Gagal memproses foto')),'image/jpeg',q))}finally{URL.revokeObjectURL(u)}}
async function postPhoto(url,blob){const r=await fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'image/jpeg','X-Requested-With':'stamet'},body:blob});let d={};try{d=await r.json()}catch(_){}if(!r.ok)throw new Error(d.error||'Gagal mengunggah foto');return d}
async function uploadPhoto(file){const full=await shrink(file,1600,.82),th=await shrink(full,360,.72);const d=await postPhoto(API+'?action=upload',full);try{await postPhoto(API+'?action=upload&thumb='+d.id,th)}catch(_){}return d.id}
function phField(){return `<div class="phf"><span class="lbl2">Foto Kondisi Alat (maks. ${MAXPH})</span><div class="phl" id="phl"></div><label class="btn phadd" id="phadd"><input type="file" name="phfile" accept="image/*" multiple style="display:none">+ Tambah Foto</label><span class="note-s">Ambil dari kamera atau galeri. Foto otomatis diperkecil sebelum diunggah.</span></div>`}
function renderPh(){const el=$('#phl');if(!el)return;el.innerHTML=phCur.map((id,k)=>`<span class="pthw"><img src="${phUrl(id,1)}" alt="Foto ${k+1}"><button type="button" class="phx" data-phx="${k}" aria-label="Hapus foto ${k+1}">×</button></span>`).join('')+(phBusy?`<span class="pthw busy">Mengunggah ${phBusy} foto…</span>`:'');const a=$('#phadd');if(a)a.style.display=phCur.length+phBusy>=MAXPH?'none':''}
const libs={};
function loadScript(src){return libs[src]||(libs[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=()=>ok();s.onerror=()=>{delete libs[src];no(new Error('Pustaka '+src+' gagal dimuat'))};document.head.appendChild(s)}))}
// ---- Laporan bulanan sesuai template asli (Excel peralatan & Word AWOS Kat III) ----
const TEK={Ragil:['Ragil Ellang Sakti, S.Tr.Inst','199910172023021004'],Arinta:['Arinta Maharani Puspitasari, S.Tr.Inst','200201012025122001'],Taqy:['Muhammad Taqy Ramadhan',''],Mughni:['Mughni','']};
const KEPALA=['Satria Topan Primadi, S.Si','198407162007011003'];
function repPref(){try{return JSON.parse(localStorage.getItem('stamet-laporan')||'{}')}catch(e){return{}}}
function openReport(){const f=$('#frm');f.dataset.mode='report';const P=repPref(),now=ymd(Date.now());
 const ms=[];for(let d=new Date(Date.UTC(2026,0,1));;d.setUTCMonth(d.getUTCMonth()+1)){const k=d.getUTCFullYear()+'-'+p2(d.getUTCMonth()+1);if(k>now.slice(0,7))break;ms.push(k)}
 const pv=new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-2,1)),defM=pv.getUTCFullYear()+'-'+p2(pv.getUTCMonth()+1);
 const tk=P.tk&&TEK[P.tk]?P.tk:(me&&TEK[me.n]?me.n:'Arinta'),tv=(P.full&&P.full[tk])||TEK[tk];
 f.innerHTML=`<h4>Unduh Laporan Bulanan</h4><p class="note-s" style="margin:0">Format sama dengan file laporan bulanan. Kondisi alat diambil dari data dashboard pada akhir bulan yang dipilih. Tanpa foto dan tanpa tanda tangan.</p>
 <fieldset class="pick"><legend>Jenis Laporan</legend><label class="pk"><input type="radio" name="jenis" value="peralatan" ${P.jenis!=='awos'?'checked':''}><span>Laporan Peralatan (Excel .xlsx)</span></label><label class="pk"><input type="radio" name="jenis" value="awos" ${P.jenis==='awos'?'checked':''}><span>Laporan AWOS Kat III (Word .docx)</span></label></fieldset>
 <div class="two"><label>Bulan Laporan<select name="bulan">${ms.map(k=>`<option value="${k}"${k===(ms.includes(defM)?defM:ms[ms.length-1])?' selected':''}>${BLN[+k.slice(5,7)-1]} ${k.slice(0,4)}</option>`).join('')}</select></label><label>Tanggal Laporan<input type="date" name="tgl" value="${now}"></label></div>
 <div class="two"><label>Teknisi Pembuat Laporan<select name="tk">${Object.keys(TEK).map(n=>`<option${n===tk?' selected':''}>${n}</option>`).join('')}</select></label><label>NIP Teknisi<input name="nip" inputmode="numeric" value="${esc(tv[1])}" placeholder="18 digit"></label></div>
 <label>Nama Lengkap Teknisi<input name="full" value="${esc(tv[0])}"></label>
 <div class="two"><label>Kepala Stasiun<input name="kepala" value="${esc(P.kepala||KEPALA[0])}"></label><label>NIP Kepala Stasiun<input name="nipk" inputmode="numeric" value="${esc(P.nipk||KEPALA[1])}"></label></div>
  <div class="row"><button class="btn" type="button" data-close>Batal</button><button class="btn pri" type="submit">Unduh Laporan</button></div>`;
 $('#dlg').showModal()}
function runReport(f){const d=Object.fromEntries(new FormData(f)),P=repPref();P.jenis=d.jenis;P.tk=d.tk;P.full=Object.assign({},P.full,{[d.tk]:[d.full.trim(),d.nip.trim()]});P.kepala=d.kepala.trim();P.nipk=d.nipk.trim();try{localStorage.setItem('stamet-laporan',JSON.stringify(P))}catch(e){}
 const q=new URLSearchParams({action:'report',jenis:d.jenis,bulan:d.bulan,tgl:d.tgl,teknisi:d.full.trim(),nip:d.nip.trim(),kepala:d.kepala.trim(),nipkepala:d.nipk.trim()});
 const btn=f.querySelector('[type=submit]');if(btn){btn.disabled=true;btn.textContent='Menyiapkan…'}
 fetch('api.php?'+q,{credentials:'same-origin'}).then(async r=>{const ct=r.headers.get('content-type')||'';
  if(!r.ok||ct.includes('json')||ct.includes('html')){let m='';try{m=(await r.json()).error||''}catch(e){}throw new Error(r.status===404||/tidak dikenal/i.test(m)?'Server belum diperbarui: salin juga server.js, folder lib/ dan templates/, lalu restart server':(m||'Gagal membuat laporan'))}
  const cd=r.headers.get('content-disposition')||'',nm=decodeURIComponent((/filename\*=UTF-8''([^;]+)/.exec(cd)||[])[1]||'laporan');const b=await r.blob();
  const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=nm;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);$('#dlg').close();toast(nm+' diunduh')})
 .catch(err=>{toast(err.message||'Gagal mengunduh laporan');if(btn){btn.disabled=false;btn.textContent='Unduh Laporan'}})}
function openExport(){const f=$('#frm');f.dataset.mode='export';
 let yy=calY,mm=calM;const ck=`${yy}-${p2(mm+1)}`;if(!dayF&&!S.logs.some(l=>ymd(l.t).startsWith(ck))&&S.logs.length){const lt=ymd(Math.max(...S.logs.map(l=>l.t)));yy=+lt.slice(0,4);mm=+lt.slice(5,7)-1}
 const last=p2(new Date(Date.UTC(yy,mm+1,0)).getUTCDate()),d0=dayF||`${yy}-${p2(mm+1)}-01`,d1=dayF||`${yy}-${p2(mm+1)}-${last}`;
 f.innerHTML=`<h4>Unduh Laporan Monitoring (Log)</h4><p class="note-s" style="margin:0">Daftar kejadian dan pemeliharaan sesuai filter, dalam format dashboard.</p><p class="note-s" style="margin:0">${op?'Foto kondisi alat ikut dimasukkan ke file PDF dan Excel.':'Foto kondisi alat hanya ikut bila masuk sebagai Admin/teknisi.'}</p><div class="two"><label>Dari Tanggal<input type="date" name="d0" value="${d0}" required></label><label>Sampai Tanggal<input type="date" name="d1" value="${d1}" required></label></div><div class="two"><label>Alat<select name="id"><option value="all">Semua Alat</option>${LI().map(i=>`<option value="${i.id}"${logF===i.id?' selected':''}>${esc(i.n)}</option>`).join('')}</select></label><label>Jenis Kegiatan<select name="j"><option value="all">Semua Jenis Kegiatan</option>${JK.map(k=>`<option value="${k}"${jenF===k?' selected':''}>${JN[k][0]}</option>`).join('')}</select></label></div><fieldset class="pick"><legend>Format File</legend>${[['pdf','PDF (.pdf)'],['xlsx','Excel (.xlsx)'],['csv','CSV (.csv)']].map(([v,l],k)=>`<label class="pk"><input type="radio" name="fmt" value="${v}"${k?'':' checked'}><span>${l}</span></label>`).join('')}</fieldset>${op?'<label class="chk"><input type="checkbox" name="foto" checked>Sertakan foto kondisi alat</label>':''}<p class="note-s" id="expnote" style="margin:0">PDF: tabel log dengan foto kecil, ditambah lampiran foto ukuran besar.</p><p class="note-s" id="expcnt" style="margin:0;font-weight:700"></p><span class="exprog" id="exprog"></span><div class="row"><button class="btn" type="button" data-close>Batal</button><button class="btn pri" type="submit" id="expgo">Unduh</button></div>`;
 $('#dlg').showModal();expCount()}
function expCount(){const f=$('#frm');if(f.dataset.mode!=='export')return;const fd=new FormData(f),s=Date.parse(fd.get('d0')+'T00:00:00+08:00'),e=Date.parse(fd.get('d1')+'T23:59:59.999+08:00'),id=fd.get('id'),j=fd.get('j');
 const n=S.logs.filter(l=>l.t>=s&&l.t<=e&&(id==='all'||l.id===id)&&(j==='all'||(JN[l.j]?l.j:'cek')===j)).length,el=$('#expcnt');if(el){el.textContent=n?`${n} catatan akan diunduh`:'Tidak ada catatan pada rentang ini — ubah tanggal atau filter';el.style.color=n?'var(--ok)':'var(--down)'}}
const EXPNOTE={pdf:'PDF: tabel log dengan foto kecil, ditambah lampiran foto ukuran besar.',xlsx:'Excel: setiap foto ditempatkan di kolom Foto 1–4 pada baris catatannya.',csv:'CSV tidak bisa memuat gambar, jadi foto dicantumkan sebagai tautan (hanya bisa dibuka setelah masuk).'};
async function loadImgs(L,prog){const ids=[...new Set(L.flatMap(l=>l.ph||[]))],out={};let k=0;
 for(const id of ids){k++;if(prog)prog.textContent=`Memuat foto ${k}/${ids.length}…`;try{const r=await fetch(phUrl(id),{credentials:'same-origin'});if(!r.ok)continue;out[id]=await shrink(await r.blob(),1000,.78,true)}catch(_){}}
 return out}
const PDFTXT=s=>String(s??'').replace(/→/g,'->').replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/×/g,'x').replace(/[^\x00-\xFF]/g,'?');
async function makePDF(L,meta,imgs,base){
 await loadScript('vendor/jspdf.umd.min.js');await loadScript('vendor/jspdf.plugin.autotable.min.js');
 const {jsPDF}=window.jspdf,doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'}),A=PDFTXT;
 const table=o=>typeof doc.autoTable==='function'?doc.autoTable(o):window.jspdf_autotable?window.jspdf_autotable.autoTable(doc,o):window.jspdfAutoTable.autoTable(doc,o);
 const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight();
 doc.setFillColor(11,79,138);doc.rect(0,0,W,22,'F');doc.setFillColor(44,154,76);doc.rect(0,22,W,1.6,'F');
 doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text('LOG KEJADIAN & PEMELIHARAAN PERALATAN',14,10.5);
 doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.text('BMKG - Stasiun Meteorologi Djalaluddin Gorontalo',14,16.5);
 doc.setTextColor(40);doc.setFontSize(9);doc.text(A(`Periode: ${meta.per}   |   Alat: ${meta.alat}   |   Jenis: ${meta.jenis}   |   Jumlah catatan: ${L.length}`),14,30);
 const ph=l=>(l.ph||[]).filter(id=>imgs[id]),hasPh=L.some(l=>ph(l).length);
 const head=[['No','Waktu (WITA)','Alat','Jenis','Status','Keterangan','Petugas'].concat(hasPh?['Foto']:[])];
 const body=L.map((l,k)=>[k+1,toInp(l.t).replace('T',' '),A(lName(l)),A(jn(l)[0]),A(l.from===l.to?ST[l.to][0]:ST[l.from][0]+' -> '+ST[l.to][0]),A(l.note)+(l.ed?A(`\n(diubah ${l.ed.n})`):''),A(l.by)].concat(hasPh?['']:[]));
 table({startY:34,head,body,theme:'grid',margin:{top:14,bottom:13,left:14,right:14},
  styles:{fontSize:8,cellPadding:1.6,valign:'middle',lineColor:[214,224,232],lineWidth:.2,textColor:[20,33,51]},
  headStyles:{fillColor:[11,79,138],textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:[245,248,251]},
  columnStyles:Object.assign({0:{cellWidth:9,halign:'center'},1:{cellWidth:26},2:{cellWidth:32},3:{cellWidth:27},4:{cellWidth:30},6:{cellWidth:26}},hasPh?{7:{cellWidth:66}}:{}),
  didParseCell:d=>{if(d.section==='body'&&hasPh&&d.column.index===7&&ph(L[d.row.index]).length)d.cell.styles.minCellHeight=24},
  didDrawCell:d=>{if(d.section!=='body'||!hasPh||d.column.index!==7)return;const ids=ph(L[d.row.index]);if(!ids.length)return;
   const pad=1.5,h=Math.min(21,d.cell.height-2*pad),ws=ids.map(id=>h*imgs[id].w/imgs[id].h),tw=ws.reduce((a,b)=>a+b,0)+pad*(ids.length-1),sc=Math.min(1,(d.cell.width-2*pad)/tw);let x=d.cell.x+pad;
   ids.forEach((id,k)=>{const w=ws[k]*sc,hh=h*sc;doc.addImage(imgs[id].url,'JPEG',x,d.cell.y+(d.cell.height-hh)/2,w,hh,id,'FAST');x+=w+pad})},
  didDrawPage:()=>{doc.setFontSize(7.5);doc.setTextColor(120);doc.text(A(`Diunduh oleh ${meta.by} - ${meta.at}`),14,H-6);doc.text('Hal. '+doc.internal.getNumberOfPages(),W-14,H-6,{align:'right'})}});
 if(hasPh){const PH=46;let y=0;
  const newPage=()=>{doc.addPage();doc.setFillColor(11,79,138);doc.rect(0,0,W,12,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text('LAMPIRAN FOTO KONDISI ALAT',14,8);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(120);doc.text(A(`Diunduh oleh ${meta.by} - ${meta.at}`),14,H-6);doc.text('Hal. '+doc.internal.getNumberOfPages(),W-14,H-6,{align:'right'});y=18};
  newPage();
  L.forEach((l,k)=>{const ids=ph(l);if(!ids.length)return;
   if(y+PH+14>H-12)newPage();
   doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(11,79,138);doc.text(A(`${k+1}. ${lName(l)}  -  ${toInp(l.t).replace('T',' ')} WITA  -  ${jn(l)[0]}`),14,y+4);
   doc.setFont('helvetica','normal');doc.setTextColor(70);doc.text(doc.splitTextToSize(A(`${l.note} (Petugas: ${l.by})`),W-28)[0],14,y+9);
   let x=14,yy=y+12;ids.forEach(id=>{const im=imgs[id];let hh=PH,w=PH*im.w/im.h;const mx=(W-28-12)/4;if(w>mx){w=mx;hh=w*im.h/im.w}
    doc.setDrawColor(214,224,232);doc.addImage(im.url,'JPEG',x,yy,w,hh,id,'FAST');doc.rect(x,yy,w,hh);x+=w+4});
   y=yy+PH+6});}
 download(base+'.pdf',doc.output('blob'),'application/pdf')}
async function makeXLSX(L,meta,imgs,base){
 await loadScript('vendor/exceljs.min.js');
 const wb=new ExcelJS.Workbook();wb.creator='Dashboard Monitoring Stamet Djalaluddin';wb.created=new Date();
 const ws=wb.addWorksheet('Log Peralatan',{views:[{state:'frozen',ySplit:5}],pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0}});
 const ph=l=>(l.ph||[]).filter(id=>imgs[id]),nPh=Math.max(0,...L.map(l=>ph(l).length));
 const cols=[['No',5],['Waktu (WITA)',17],['Alat',24],['Jenis',23],['Status',24],['Keterangan',46],['Petugas',22]];for(let k=0;k<nPh;k++)cols.push(['Foto '+(k+1),19]);
 ws.columns=cols.map(([,w])=>({width:w}));
 const bd={top:{style:'thin',color:{argb:'FFD6E0E8'}},left:{style:'thin',color:{argb:'FFD6E0E8'}},bottom:{style:'thin',color:{argb:'FFD6E0E8'}},right:{style:'thin',color:{argb:'FFD6E0E8'}}};
 [['LOG KEJADIAN & PEMELIHARAAN PERALATAN',{bold:true,size:14,color:{argb:'FF0B4F8A'}}],['BMKG · Stasiun Meteorologi Djalaluddin Gorontalo',{bold:true,size:11}],[`Periode: ${meta.per}  |  Alat: ${meta.alat}  |  Jenis: ${meta.jenis}  |  Jumlah catatan: ${L.length}  |  Diunduh oleh ${meta.by}, ${meta.at}`,{size:10,color:{argb:'FF566879'}}]].forEach(([v,f],k)=>{ws.mergeCells(k+1,1,k+1,cols.length);const c=ws.getCell(k+1,1);c.value=v;c.font=f});
 const hr=ws.getRow(5);cols.forEach(([t],k)=>{const c=hr.getCell(k+1);c.value=t;c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF0B4F8A'}};c.alignment={vertical:'middle',horizontal:'center',wrapText:true};c.border=bd});hr.height=24;
 const SC={ok:'FF2C9A4C',warn:'FFB07A0E',down:'FFD2443E',mnt:'FF2F74C0'},ids={};
 L.forEach((l,k)=>{const r=ws.getRow(6+k),it=byId(l.id);
  r.values=[k+1,toInp(l.t).replace('T',' '),lName(l),jn(l)[0],l.from===l.to?ST[l.to][0]:ST[l.from][0]+' → '+ST[l.to][0],l.note+(l.ed?` (diubah ${l.ed.n})`:''),l.by];
  for(let c=1;c<=cols.length;c++){const x=r.getCell(c);x.border=bd;x.alignment={vertical:'middle',wrapText:true,horizontal:c===1?'center':'left'};if(k%2)x.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF5F8FB'}}}
  r.getCell(5).font={bold:l.from!==l.to,color:{argb:SC[l.to]||'FF000000'}};
  const pp=ph(l);if(pp.length){r.height=82;pp.forEach((id,j)=>{const im=imgs[id];if(!ids[id])ids[id]=wb.addImage({base64:im.url,extension:'jpeg'});
   let h=100,w=h*im.w/im.h;if(w>128){w=128;h=w*im.h/im.w}ws.addImage(ids[id],{tl:{col:7+j+0.06,row:5+k+0.06},ext:{width:w,height:h},editAs:'oneCell'})})}
 });
 ws.autoFilter={from:{row:5,column:1},to:{row:5,column:7}};
 const buf=await wb.xlsx.writeBuffer();download(base+'.xlsx',new Blob([buf]),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
async function runExport(o){
 if(!op)o.foto=false;if(expBusy)return;expBusy=true;
 const btn=$('#expgo'),prog=$('#exprog');if(btn){btn.disabled=true;btn.textContent='Menyiapkan…'}
 try{const s=Date.parse(o.d0+'T00:00:00+08:00'),e=Date.parse(o.d1+'T23:59:59.999+08:00');
  if(!(e>=s)){toast('Rentang tanggal tidak valid');return}
  const L=S.logs.filter(l=>l.t>=s&&l.t<=e&&(o.id==='all'||l.id===o.id)&&(o.j==='all'||(JN[l.j]?l.j:'cek')===o.j)).sort((a,b)=>a.t-b.t);
  if(!L.length){toast('Tidak ada catatan pada rentang dan filter ini');return}
  const meta={per:o.d0===o.d1?fDay(o.d0):`${fDay(o.d0)} s.d. ${fDay(o.d1)}`,alat:o.id==='all'?'Semua Alat':(byId(o.id)||{}).n,jenis:o.j==='all'?'Semua Jenis Kegiatan':JN[o.j][0],by:me?me.n:'Pengguna umum',at:`${fDay(ymd(Date.now()))} ${toInp(Date.now()).slice(11)} WITA`};
  const base=`log-peralatan-${o.d0}_sd_${o.d1}`;
  if(o.fmt==='csv')download(base+'.csv','﻿'+logCSVof(L,o.foto),'text/csv;charset=utf-8');
  else{const imgs=o.foto?await loadImgs(L,prog):{};if(prog)prog.textContent='Menyusun file…';if(o.fmt==='pdf')await makePDF(L,meta,imgs,base);else await makeXLSX(L,meta,imgs,base)}
  $('#dlg').close();toast(`File ${o.fmt.toUpperCase()} diunduh (${L.length} catatan)`)}
 catch(err){console.error(err);toast('Gagal membuat file: '+(err.message||err))}
 finally{expBusy=false;if(btn&&btn.isConnected){btn.disabled=false;btn.textContent='Unduh'}if(prog&&prog.isConnected)prog.textContent=''}}
function openAkses(){
 const T=S.techs||[];$('#frm').dataset.mode='akses';
 $('#frm').innerHTML=`<h4>Kelola akses &amp; izin</h4><p class="note-s" style="margin:0">Kosongkan kolom PIN bila tidak ingin mengubahnya. PIN 4–6 angka.</p><table><thead><tr><th>Pengguna</th><th>PIN baru</th><th>Izin ubah on duty</th></tr></thead><tbody>${T.map((n,k)=>`<tr><td><b>${esc(n)}</b><br><span class="note-s">Teknisi</span></td><td><input name="pin_${k}" type="password" inputmode="numeric" autocomplete="new-password" placeholder="••••" aria-label="PIN baru ${esc(n)}"></td><td><label class="pk"><input type="checkbox" name="perm" value="${esc(n)}"${(S.dutyPerm||[]).includes(n)?' checked':''}><span>Diizinkan</span></label></td></tr>`).join('')}<tr><td><b>Admin</b><br><span class="note-s">Semua akses</span></td><td><input name="pin_admin" type="password" inputmode="numeric" autocomplete="new-password" placeholder="••••" aria-label="PIN baru Admin"></td><td class="note-s">Selalu diizinkan</td></tr></tbody></table><p class="note-s" style="margin:0">Semua teknisi yang masuk tetap bisa memperbarui status alat dan mencatat log. Hanya Admin yang bisa membuka menu ini serta impor data.</p><div class="row"><button class="btn" type="button" data-close>Batal</button><button class="btn pri" type="submit">Simpan akses</button></div>`;
 $('#dlg').showModal();
}
const defPick=()=>{const T=S.techs||[],D=(S.duty||[]).filter(n=>T.includes(n)).slice(0,4);return D.length?D:T.slice(0,1)};
const byPick=sel=>`<fieldset class="pick"><legend>Teknisi On Duty (Maks. 4)</legend>${(S.techs||[]).map(n=>`<label class="pk"><input type="checkbox" name="by" value="${esc(n)}"${sel.includes(n)?' checked':''}><span>${esc(n)}</span></label>`).join('')}</fieldset>`;
const defBy=()=>(S.duty&&S.duty[0])||(S.techs||[])[0]||'';
const bySel=v=>{const T=S.techs||[],L=!v||T.includes(v)?T:[v,...T];return `<select name="by">${L.map(n=>`<option${n===v?' selected':''}>${esc(n)}</option>`).join('')}</select>`};
function renderDuty(){const T=S.techs||[],D=(S.duty||[]).filter(n=>T.includes(n)),can=canDuty();
 const tags=D.length?D.map(n=>`<span class="tag" style="--c:var(--blue2)">${esc(n)}</span>`).join(''):'<span class="note-s">Belum diatur</span>';
 const by=S.dutyBy?`<span class="note-s">Diubah oleh ${esc(S.dutyBy.n)} · ${fT(S.dutyBy.t)}</span>`:'';
 $('#duty').innerHTML=`<div class="dutyrow"><span class="lbl">Teknisi on duty</span>${can?T.map(n=>`<button type="button" class="chip" data-duty="${esc(n)}" aria-pressed="${D.includes(n)}">${esc(n)}</button>`).join(''):tags}${me&&!can?'<span class="note-s">Anda tidak punya izin mengubah teknisi on duty</span>':''}${by}</div>`}
const ymd=t=>toInp(t).slice(0,10);
const jn=l=>JN[l.j]||JN.cek;
const JK=['cek','gangguan','kal','pm','cm']; // jenis kegiatan yang bisa dipilih
const fD=t=>{const d=toInp(t);return `${+d.slice(8,10)} ${BLS[+d.slice(5,7)-1]} ${d.slice(0,4)}`};
// ---- Titik & sensor (AWOS Kat III: Met Garden / RWY 09 / RWY 27) ----
const KD={B:['Baik','var(--ok)'],R:['Rusak ringan','var(--warn)'],RB:['Rusak berat','var(--down)']},KW={B:0,R:1,RB:2};
const BLS=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const ptName=(id,k)=>{const it=byId(id),p=it&&it.pts&&it.pts.find(p=>p.k===k);return p?p.n:''};
const lName=l=>{const it=byId(l.id),n=it?it.n:l.id,p=l.pt?ptName(l.id,l.pt):'';return p?n+' — '+p:n};
const ptWorst=p=>p.sensors.reduce((w,x)=>KW[x.c]>KW[w]?x.c:w,'B');
function ptChips(i){if(!i.pts)return'';return `<div class="ptc">${i.pts.map(p=>{const nb=p.sensors.filter(x=>x.c==='B').length,w=ptWorst(p);return `<span style="--k:${KD[w][1]}"><i></i>${esc(p.n)} ${nb}/${p.sensors.length}</span>`}).join('')}</div>`}
function ptMonths(i){const ks=new Set();i.pts.forEach(p=>p.sensors.forEach(x=>Object.keys(x.h||{}).forEach(k=>ks.add(k))));return [...ks].sort().slice(-12)}
function ptView(i){if(!i.pts)return'';const M=ptMonths(i);
 return `<div class="ptv"><b style="font-size:15px">Kondisi Sensor per Titik</b><p class="note-s" style="margin:0">B = Baik · R = Rusak ringan (masih dapat diperbaiki) · RB = Rusak berat. Kolom bulan sesuai laporan bulanan AWOS.</p>${i.pts.map(p=>{const nb=p.sensors.filter(x=>x.c==='B').length;return `<details class="ptd"${ptWorst(p)!=='B'?' open':''}><summary><span class="dot" style="background:${KD[ptWorst(p)][1]}"></span>${esc(p.n)} <small>${nb} dari ${p.sensors.length} baik</small></summary><div class="ptw"><table class="ptt"><thead><tr><th>Sensor / Perangkat</th>${M.map(k=>`<th class="m">${BLS[+k.slice(5,7)-1]}<br><small>${k.slice(2,4)}</small></th>`).join('')}<th>Keterangan</th></tr></thead><tbody>${p.sensors.map(x=>{let last='B';return `<tr><td><b>${esc(x.n)}</b><small>${esc([x.m,x.q,x.th&&('th. '+x.th),x.kal&&('kal. '+x.kal)].filter(Boolean).join(' · '))}</small></td>${M.map(k=>{const c=(x.h||{})[k]||null;if(c)last=c;return c?`<td class="m"><span class="kc" style="--k:${KD[c][1]}" title="${KD[c][0]}">${c}</span></td>`:'<td class="m"><span class="kc na">–</span></td>'}).join('')}<td class="kt">${esc(x.ket||'')}</td></tr>`}).join('')}</tbody></table></div></details>`}).join('')}</div>`}
function ptEdit(i){if(!i.pts)return'';return `<details class="ptd"><summary>Kondisi sensor per titik <small>ubah bila ada perubahan</small></summary>${i.pts.map((p,pi)=>`<fieldset class="pte"><legend>${esc(p.n)}</legend>${p.sensors.map((x,xi)=>`<label class="pter"><span>${esc(x.n)}</span><select name="sc_${pi}_${xi}">${Object.keys(KD).map(k=>`<option value="${k}"${k===x.c?' selected':''}>${k} · ${KD[k][0]}</option>`).join('')}</select></label>`).join('')}</fieldset>`).join('')}</details>`}
const ptSel=(id,cur)=>{const it=byId(id);return it&&it.pts?`<label>Titik<select name="pt"><option value="">Seluruh titik</option>${it.pts.map(p=>`<option value="${p.k}"${p.k===cur?' selected':''}>${esc(p.n)}</option>`).join('')}</select></label>`:''};
const defJ=s=>s==='warn'||s==='down'?'gangguan':s==='mnt'?'pm':'';
const fDay=k=>`${HARI[new Date(Date.UTC(+k.slice(0,4),+k.slice(5,7)-1,+k.slice(8,10))).getUTCDay()]}, ${+k.slice(8,10)} ${BLN[+k.slice(5,7)-1]} ${k.slice(0,4)}`;
const jSel=(v,none)=>`<label>Jenis Kegiatan<select name="j">${none?`<option value=""${v===''?' selected':''}>Tidak dicatat di log</option>`:''}${JK.map(k=>`<option value="${k}"${k===v?' selected':''}>${JN[k][0]}</option>`).join('')}</select></label>`;
function setToday(){const k=ymd(Date.now());calY=+k.slice(0,4);calM=+k.slice(5,7)-1}
const tc=s=>String(s).replace(/(^|[\s(\/-])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase());
const p2=n=>String(n).padStart(2,'0');
const pct=v=>(v*100).toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
const jam=ms=>(ms/36e5).toLocaleString('id-ID',{maximumFractionDigits:1});
let statKey='';
function mRange(k){const y=+k.slice(0,4),m=+k.slice(5,7),s=Date.parse(`${y}-${p2(m)}-01T00:00:00+08:00`),E=Date.parse(`${m===12?y+1:y}-${p2(m===12?1:m+1)}-01T00:00:00+08:00`);return{s,e:Math.min(E,Date.now()),E,y,m}}
function itemStat(i,s,e){
 const L=S.logs.filter(l=>l.id===i.id).sort((a,b)=>a.t-b.t),pre=L.filter(l=>l.t<s),inM=L.filter(l=>l.t>=s&&l.t<e);
 let nxt=L.find(l=>l.t>=s),cur=pre.length?pre[pre.length-1].to:nxt?nxt.from:i.s,t=s,ep=cur!=='ok'?s:null,eps=0;const d={ok:0,warn:0,down:0,mnt:0},rec=[],segs=[],jc={cek:0,gangguan:0,kal:0,pm:0,cm:0};
 for(const l of inM){d[cur]+=l.t-t;if(l.t>t)segs.push([t,l.t,cur]);t=l.t;const nx=l.to;if(cur==='ok'&&nx!=='ok'){ep=l.t;eps++}if(cur!=='ok'&&nx==='ok'&&ep!=null){rec.push(l.t-ep);ep=null}cur=nx;jc[JN[l.j]?l.j:'cek']++}
 d[cur]+=Math.max(0,e-t);if(e>t)segs.push([t,e,cur]);const tot=Math.max(e-s,1);
 return{i,d,tot,av:(d.ok+d.warn)/tot,nr:d.ok/tot,eps,mttr:rec.length?rec.reduce((a,b)=>a+b,0)/rec.length:null,jc,n:inM.length,segs,L:inM}
}
function computeStats(){const r=mRange(statKey);return{r,rows:LI().map(i=>itemStat(i,r.s,r.e))}}
function perLabel(r){const dd=+toInp(r.e-1).slice(8,10),full=r.e>=r.E;return `1–${dd} ${BLN[r.m-1]} ${r.y}${full?'':' (Berjalan)'}`}
const SK={ok:['Normal','var(--sOk)'],warn:['Gangguan','var(--sWarn)','var(--sWarnT)'],down:['Rusak','var(--sDown)'],mnt:['Maintenance','var(--sMnt)']},SORD=['ok','warn','down','mnt'],SPRI=['down','mnt','warn','ok'];
let statF='all',statSort='grp',statRows=null,statR=null;
const aCol=v=>v>=.99?'var(--sOk)':v>=.95?'var(--sWarnT)':'var(--sDown)';
const needs=x=>x.av<.9999||x.i.s!=='ok'||x.jc.gangguan>0||x.d.warn>0;
function reasons(x){const a=[];if(x.i.s!=='ok')a.push('Sekarang '+SK[x.i.s][0].toLowerCase());if(x.d.down)a.push('rusak '+jam(x.d.down)+' jam');if(x.d.mnt)a.push('maintenance '+jam(x.d.mnt)+' jam');if(x.d.warn)a.push('gangguan '+jam(x.d.warn)+' jam');if(x.jc.gangguan)a.push(x.jc.gangguan+'× kejadian gangguan');const s=a.join(' · ');return s.charAt(0).toUpperCase()+s.slice(1)}
function dayCells(x,r){const n=Math.round((r.E-r.s)/864e5),out=[];for(let k=0;k<n;k++){const a=r.s+k*864e5,b=Math.min(a+864e5,r.e);if(a>=r.e){out.push(null);continue}const dd={ok:0,warn:0,down:0,mnt:0};x.segs.forEach(([p,q,s])=>{const o=Math.min(q,b)-Math.max(p,a);if(o>0)dd[s]+=o});out.push({k,dd,w:SPRI.find(s=>dd[s]>0)||'ok'})}return out}
const dayTip=(c,r)=>`${c.k+1} ${BLN[r.m-1]}: `+SORD.filter(s=>c.dd[s]>0).map(s=>SK[s][0]+' '+jam(c.dd[s])+' jam').join(', ');
function strip(x,r,big){const c=dayCells(x,r);return `<div class="dstrip${big?' big':''}" style="--n:${c.length}" role="img" aria-label="Status harian ${esc(x.i.n)}">${c.map((v,k)=>v?`<i style="background:${SK[v.w][1]}" title="${esc(dayTip(v,r))}"></i>`:`<i class="fut" title="${k+1} ${BLN[r.m-1]}: belum berjalan"></i>`).join('')}</div>`}
function renderStats(){
 const now=ymd(Date.now()),ck=now.slice(0,7),ks=new Set([ck]);const pv=new Date(Date.UTC(+ck.slice(0,4),+ck.slice(5,7)-2,1));ks.add(pv.getUTCFullYear()+'-'+p2(pv.getUTCMonth()+1));S.logs.forEach(l=>ks.add(ymd(l.t).slice(0,7)));
 if(!statKey||statKey>ck)statKey=ck;ks.add(statKey);
 const keys=[...ks].filter(k=>k<=ck).sort().reverse();
 $('#statm').innerHTML=keys.map(k=>`<option value="${k}"${k===statKey?' selected':''}>${BLN[+k.slice(5,7)-1]} ${k.slice(0,4)}${k===ck?' (Berjalan)':''}</option>`).join('');
 $('#smnext').disabled=statKey>=ck;
 const {r,rows}=computeStats();statRows=rows;statR=r;
 if(r.e<=r.s||!rows.length){$('#stath').textContent='Periode belum dimulai';return}
 const avg=f=>rows.reduce((a,x)=>a+f(x),0)/rows.length,sum=f=>rows.reduce((a,x)=>a+f(x),0);
 const A1=avg(x=>x.av),TT=sum(x=>x.tot),tot={};SORD.forEach(k=>tot[k]=sum(x=>x.d[k]));
 const att=rows.filter(needs).sort((a,b)=>a.av-b.av||((b.i.s!=='ok')-(a.i.s!=='ok')));
 $('#statsub').textContent=perLabel(r);
 $('#statpct').textContent=pct(A1);$('#statpct').style.color=aCol(A1);
 let off=0;const R=50,C=2*Math.PI*R;
 $('#statring').innerHTML=`<circle cx="60" cy="60" r="${R}" fill="none" stroke="var(--line)" stroke-width="13"/>`+SORD.map(k=>{if(!tot[k])return'';const L=tot[k]/TT*C,s=`<circle cx="60" cy="60" r="${R}" fill="none" stroke="${SK[k][1]}" stroke-width="13" stroke-dasharray="${Math.max(L-1.2,0.6)} ${C}" stroke-dashoffset="${-off}"/>`;off+=L;return s}).join('');
 $('#stath').textContent=att.length?`Ketersediaan rata-rata ${pct(A1)} — ${att.length} dari ${rows.length} alat perlu perhatian`:`Semua ${rows.length} alat tersedia penuh — ketersediaan ${pct(A1)}`;
 $('#stathint').textContent=statKey===ck?'Bulan berjalan, angka masih bertambah. Untuk laporan awal bulan, pilih bulan sebelumnya dengan tombol ‹.':`Periode lengkap ${BLN[r.m-1]} ${r.y}, siap untuk laporan bulanan.`;
 const full=rows.filter(x=>x.nr>=0.9999).length,downN=rows.filter(x=>x.d.down>0).length;
 const tiles=[['ok',pct(tot.ok/TT),`${full} dari ${rows.length} alat normal sepanjang periode`],['warn',jam(tot.warn)+' jam',`${sum(x=>x.jc.gangguan)} kejadian gangguan`],['down',jam(tot.down)+' jam',`${downN} alat pernah rusak · ${sum(x=>x.jc.cm)} corrective`],['mnt',jam(tot.mnt)+' jam',`${sum(x=>x.jc.pm)} preventive · ${sum(x=>x.jc.kal)} kalibrasi`]];
 $('#stattiles').innerHTML=tiles.map(([k,v,s])=>`<div class="stile${k==='warn'?' y':''}" style="--k:${SK[k][1]}"><div class="lb"><i></i>${SK[k][0]}</div><b>${v}</b><small>${s}</small></div>`).join('');
 $('#statattn').innerHTML=att.length?`<div class="attn warn"><div class="ah"><b>Perlu Perhatian</b><span>${att.length} alat · ketuk untuk rincian</span></div>${att.slice(0,5).map(x=>`<button type="button" class="arow" data-sd="${x.i.id}"><span class="ind${x.i.s==='ok'?'':' live'}" style="--k:${SK[x.i.s][1]}"></span><span class="an"><b>${esc(x.i.n)}</b><small>${esc(reasons(x))}</small></span><span class="av" style="--a:${aCol(x.av)}">${pct(x.av)}</span></button>`).join('')}${att.length>5?`<button type="button" class="amore" data-sf="att">Lihat semua ${att.length} alat yang perlu perhatian ›</button>`:''}</div>`:`<div class="attn good"><span class="ind" style="--k:var(--sOk)"></span><div><b>Semua alat tersedia penuh</b><small>Tidak ada gangguan, kerusakan, atau maintenance pada periode ini.</small></div></div>`;
 const cnt={all:rows.length,att:att.length,ok:rows.length-att.length};
 $('#statfil').innerHTML=[['all','Semua'],['att','Perlu Perhatian'],['ok','Tanpa Kendala']].map(([k,l])=>`<button type="button" class="chip" data-sf="${k}" aria-pressed="${statF===k}">${l}<span class="cn">${cnt[k]}</span></button>`).join('');
 $('#statsort').value=statSort;
 const vis=rows.filter(x=>statF==='all'||(statF==='att'?needs(x):!needs(x)));
 const cardH=x=>{const k=SK[x.i.s],chips=[];
  if(x.jc.gangguan||x.d.warn)chips.push(['warn',`Gangguan ${x.jc.gangguan}× · ${jam(x.d.warn)} j`]);
  if(x.d.down||x.jc.cm)chips.push(['down',`Rusak ${jam(x.d.down)} j${x.jc.cm?' · CM '+x.jc.cm:''}`]);
  if(x.d.mnt||x.jc.pm||x.jc.kal)chips.push(['mnt',`Maint. ${jam(x.d.mnt)} j${x.jc.pm?' · PM '+x.jc.pm:''}${x.jc.kal?' · Kal '+x.jc.kal:''}`]);
  if(!chips.length)chips.push(['ok','Tanpa Kendala']);
  return `<button type="button" class="scard" data-sd="${x.i.id}" style="--k:${k[1]}"><div class="top"><span class="ind${x.i.s==='ok'?'':' live'}" title="Status sekarang: ${k[0]}"></span><span class="nm">${esc(x.i.n)}<small>Sekarang: ${k[0]}${x.mttr!=null?' · Pemulihan '+jam(x.mttr)+' j':''}</small></span><span class="av" style="--a:${aCol(x.av)}">${pct(x.av)}<small>tersedia</small></span></div>${strip(x,r)}<div class="chips">${chips.map(([q,t])=>`<span class="sc" style="--k:${SK[q][1]};${SK[q][2]?'--kt:'+SK[q][2]:''}">${t}</span>`).join('')}</div></button>`};
 let html;
 if(statSort==='grp')html=Object.keys(GR).map(g=>{const L=vis.filter(x=>x.i.g===g);return L.length?`<div class="sgh">${tc(GR[g][0])}<span>· ${L.length} alat</span></div>`+L.map(cardH).join(''):''}).join('');
 else html=vis.slice().sort(statSort==='low'?(a,b)=>a.av-b.av||a.nr-b.nr:(a,b)=>a.i.n.localeCompare(b.i.n,'id')).map(cardH).join('');
 $('#statbars').innerHTML=html||'<div class="empty" style="grid-column:1/-1">Tidak ada alat pada filter ini.</div>';
 const hc=(k,v)=>v?`<td class="n hk" style="--k:${SK[k][1]};${SK[k][2]?'--kt:'+SK[k][2]:''}">${jam(v)}</td>`:'<td class="n">0</td>';
 $('#statt').innerHTML=`<thead><tr><th>Alat</th><th class="n">Ketersediaan</th><th class="n">Normal</th><th class="n">Gangguan (Jam)</th><th class="n">Rusak (Jam)</th><th class="n">Maintenance (Jam)</th><th class="n">Kejadian Gangguan</th><th class="n">Pengecekan</th><th class="n">Kalibrasi</th><th class="n">PM</th><th class="n">CM</th><th class="n">Pemulihan Rata-Rata</th></tr></thead><tbody>${rows.map(x=>`<tr><td><span class="dot" style="background:${SK[x.i.s][1]}"></span>${esc(x.i.n)}</td><td class="n" style="color:${aCol(x.av)};font-weight:700">${pct(x.av)}</td><td class="n">${pct(x.nr)}</td>${hc('warn',x.d.warn)}${hc('down',x.d.down)}${hc('mnt',x.d.mnt)}<td class="n">${x.jc.gangguan}</td><td class="n">${x.jc.cek}</td><td class="n">${x.jc.kal}</td><td class="n">${x.jc.pm}</td><td class="n">${x.jc.cm}</td><td class="n">${x.mttr==null?'–':jam(x.mttr)+' jam'}</td></tr>`).join('')}</tbody>`;
}
function openStatDetail(id){const x=(statRows||[]).find(v=>v.i.id===id);if(!x)return;const r=statR,k=SK[x.i.s],f=$('#frm');f.dataset.mode='view';
 const n=Math.round((r.E-r.s)/864e5),lab=[];for(let d=1;d<=n;d++)if(d===1||d%5===0)lab.push(`<span style="grid-column:${d}">${d}</span>`);
 const L=x.L.slice().sort((a,b)=>b.t-a.t);
 f.innerHTML=`<h4>${esc(x.i.n)}</h4><p class="note-s" style="margin:0">${perLabel(r)} · Sekarang: <b style="color:${k[1]}">${k[0]}</b></p>
 <div class="sdbig"><div><b style="color:${aCol(x.av)}">${pct(x.av)}</b><span>Ketersediaan</span></div><div><b>${pct(x.nr)}</b><span>Waktu Normal</span></div><div><b>${x.mttr==null?'–':jam(x.mttr)+' j'}</b><span>Pemulihan Rata-Rata</span></div></div>
 <div><span class="lbl2">Status Harian</span>${strip(x,r,1)}<div class="dlab" style="--n:${n}">${lab.join('')}</div></div>
 <div class="hrs">${SORD.map(s=>`<div><i class="dot" style="background:${SK[s][1]}"></i>${SK[s][0]}<b>${jam(x.d[s])} jam</b></div>`).join('')}</div>
 <div><span class="lbl2">Catatan Periode Ini (${L.length})</span>${L.length?`<div class="sdlog">${L.slice(0,40).map(l=>`<div><span class="tag" style="--c:${jn(l)[1]}">${jn(l)[0]}</span> <span class="note-s">${fT(l.t)}</span><br>${l.from!==l.to?`<b style="color:${SK[l.to][1]}">${SK[l.from][0]} → ${SK[l.to][0]}</b> · `:''}${esc(l.note)} <span class="note-s">(${esc(l.by)})</span></div>`).join('')}</div>`:'<p class="note-s" style="margin:4px 0 0">Tidak ada catatan pada periode ini.</p>'}</div>
 <div class="row"><button class="btn" type="button" data-golog="${x.i.id}">Lihat di Log</button><button class="btn pri" value="x">Tutup</button></div>`;
 $('#dlg').showModal()}
function reportText(){
 const {r,rows}=computeStats(),avg=f=>rows.reduce((a,x)=>a+f(x),0)/rows.length,sum=f=>rows.reduce((a,x)=>a+f(x),0);
 const L=['LAPORAN KINERJA PERALATAN METEOROLOGI','Stasiun Meteorologi Djalaluddin Gorontalo','Periode: '+perLabel(r),'',
 'Ketersediaan operasional rata-rata: '+pct(avg(x=>x.av)),'Rata-rata waktu Normal: '+pct(avg(x=>x.nr)),
 `Kejadian gangguan: ${sum(x=>x.jc.gangguan)} | Pengecekan: ${sum(x=>x.jc.cek)} | Kalibrasi: ${sum(x=>x.jc.kal)} | Preventive Maintenance: ${sum(x=>x.jc.pm)} | Corrective Maintenance: ${sum(x=>x.jc.cm)}`,''];
 let no=1;Object.keys(GR).forEach(g=>{L.push(GR[g][0].toUpperCase());rows.filter(x=>x.i.g===g).forEach(x=>L.push(`${no++}. ${x.i.n} — ketersediaan ${pct(x.av)}, normal ${pct(x.nr)}; gangguan ${jam(x.d.warn)} jam, rusak ${jam(x.d.down)} jam, pemeliharaan ${jam(x.d.mnt)} jam; kejadian gangguan ${x.jc.gangguan}, kalibrasi ${x.jc.kal}, PM ${x.jc.pm}, CM ${x.jc.cm}`+(x.mttr==null?'':`; pemulihan rata-rata ${jam(x.mttr)} jam`)));L.push('')});
 const notes=S.logs.filter(l=>l.t>=r.s&&l.t<r.e&&(l.j==='gangguan'||l.j==='cm')).sort((a,b)=>a.t-b.t);
 if(notes.length){L.push('CATATAN GANGGUAN & PERBAIKAN');notes.forEach(l=>L.push(`- ${fT(l.t)} | ${lName(l)} | ${jn(l)[0]}: ${l.note} (${l.by})`));L.push('')}
 L.push('Disusun: '+fDay(ymd(Date.now()))+(S.duty&&S.duty.length?' | Teknisi on duty: '+S.duty.join(', '):''));
 return L.join('\n');
}
function statCSV(){const {rows}=computeStats();return [['Alat','Kelompok','Ketersediaan (%)','Normal (%)','Gangguan (jam)','Rusak (jam)','Pemeliharaan (jam)','Kejadian gangguan','Pengecekan','Kalibrasi','PM','CM','Pemulihan rata-rata (jam)']].concat(rows.map(x=>[x.i.n,GR[x.i.g][0],(x.av*100).toFixed(1),(x.nr*100).toFixed(1),(x.d.warn/36e5).toFixed(1),(x.d.down/36e5).toFixed(1),(x.d.mnt/36e5).toFixed(1),x.jc.gangguan,x.jc.cek,x.jc.kal,x.jc.pm,x.jc.cm,x.mttr==null?'':(x.mttr/36e5).toFixed(1)])).map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n')}
function renderCal(){
 const td=ymd(Date.now()),first=new Date(Date.UTC(calY,calM,1)).getUTCDay(),n=new Date(Date.UTC(calY,calM+1,0)).getUTCDate(),map={};
 S.logs.forEach(l=>{const k=ymd(l.t);(map[k]=map[k]||new Set()).add(JN[l.j]?l.j:'cek')});
 let cells=HARI.map((h,i)=>`<div class="dn${i?'':' sun'}">${h.slice(0,3)}</div>`).join('')+'<div></div>'.repeat(first);
 for(let d=1;d<=n;d++){const k=`${calY}-${String(calM+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`,dow=(first+d-1)%7,js=map[k]?[...map[k]]:[];
  cells+=`<button type="button" class="day${dow?'':' sun'}${k===td?' today':''}${k===dayF?' sel':''}" data-day="${k}" aria-label="${fDay(k)}${js.length?', ada catatan':''}"><span>${d}</span><span class="ds">${js.slice(0,3).map(j=>`<i style="background:${JN[j][1]}"></i>`).join('')}</span></button>`}
 $('#calbody').innerHTML=`<div class="nav"><button type="button" data-cal="-1" aria-label="Bulan sebelumnya">‹</button><b>${BLN[calM]} ${calY}</b><button type="button" data-cal="1" aria-label="Bulan berikutnya">›</button></div><div class="grid7">${cells}</div><div class="row" style="justify-content:flex-start;margin-top:10px"><button class="btn" type="button" data-cal="0">Hari Ini</button></div><div class="legend">${JK.map(k=>JN[k]).map(v=>`<span><i class="dot" style="background:${v[1]}"></i>${v[0]}</span>`).join('')}</div><p class="note-s" style="margin:8px 0 0">Klik tanggal untuk melihat catatan hari itu.</p>`;
}
function tick(){const n=Date.now(),hm=fmt(n,{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).replace(/\./g,':'),k=ymd(n);const ce=$('#clk'),de=$('#dte');if(ce)ce.textContent=hm;if(de)de.textContent=fmt(n,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · WITA';if(lastDay&&lastDay!==k)renderCal();lastDay=k}
function counts(list){const c={ok:0,warn:0,down:0,mnt:0};list.forEach(i=>c[i.s]++);return c}
function renderHero(){
 const c=counts(S.items),N=S.items.length,pct=Math.round(c.ok/N*100);
 $('#pct').textContent=pct+'%';
 let off=0,r=50,C=2*Math.PI*r,arcs='';
 ['ok','warn','mnt','down'].forEach(k=>{if(!c[k])return;const L=c[k]/N*C;arcs+=`<circle cx="60" cy="60" r="${r}" fill="none" stroke="${ST[k][1]}" stroke-width="14" stroke-dasharray="${Math.max(L-1.5,0)} ${C}" stroke-dashoffset="${-off}"/>`;off+=L});
 $('#ringsvg').innerHTML=`<circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--line)" stroke-width="14"/>`+arcs;
 const bad=S.items.filter(i=>i.s==='down'),warn=S.items.filter(i=>i.s==='warn'),mnt=S.items.filter(i=>i.s==='mnt');
 $('#headline').textContent=c.ok===N?`Semua ${N} alat beroperasi normal`:`${c.ok} dari ${N} alat normal`+[['down','rusak'],['warn','gangguan'],['mnt','pemeliharaan']].filter(([k])=>c[k]).map(([k,w])=>` · ${c[k]} ${w}`).join('');
 const h2=byId('h2'),stale=S.items.filter(i=>Date.now()-i.t>864e5).length,hw=[];
 if(h2.psi!=null&&h2.psi<PSI_MIN)hw.push('tekanan tabung rendah');if(h2.full<=1)hw.push('stok standby menipis');
 $('#hsub').innerHTML=`<span>Hidrogen: ${h2.inst||0} terpasang · ${h2.full} standby · ${h2.empty} kosong${hw.length?` <b class="psilo">(${hw.join(', ')})</b>`:''}</span>${stale?`<span class="stl"><i></i>${stale} alat belum dicek &gt;24 jam</span>`:''}`;
 $('#kpis').innerHTML=Object.keys(ST).map(k=>`<button type="button" class="kpi k-${k}" data-f="${filt===k?'all':k}" aria-pressed="${filt===k}" title="Tampilkan alat ${ST[k][0].toLowerCase()}"><b>${c[k]}</b><span><i class="dot" style="background:${ST[k][1]}"></i>${ST[k][0]}</span></button>`).join('');
 $('#grps').innerHTML=Object.keys(GR).map(g=>{const L=S.items.filter(i=>i.g===g),cc=counts(L);return `<div class="grp-row"><span>${GR[g][2]}</span><div class="bar" role="img" aria-label="${GR[g][0]}: ${cc.ok} normal dari ${L.length}">${['ok','warn','mnt','down'].map(k=>cc[k]?`<i style="width:${cc[k]/L.length*100}%;background:${ST[k][1]}"></i>`:'').join('')}</div><em>${cc.ok}/${L.length}</em></div>`}).join('');
}
function renderFilters(){
 $('#filters').innerHTML=(filt!=='all'?`<button class="chip" type="button" data-f="all" aria-pressed="true">${ST[filt][0]} ✕</button>`:'')+`<input class="search" id="q" type="search" placeholder="Cari alat…" value="${esc(q)}" aria-label="Cari alat">`;
}
function card(i){
 const st=ST[i.s],stale=Date.now()-i.t>864e5;
 const tank=i.id==='h2'?`<div class="h2tank" aria-label="${i.inst||0} terpasang, ${i.full} standby, ${i.empty} kosong">${'<i class="p"></i>'.repeat(Math.min(i.inst||0,24))}<i class="gap"></i>${'<i class="f"></i>'.repeat(Math.min(i.full,24))}<i class="gap"></i>${'<i></i>'.repeat(Math.min(i.empty,24))}</div><div class="h2leg"><span><i class="dot" style="background:var(--green)"></i>${i.inst||0} terpasang${i.psi!=null&&i.inst?` · <b class="${i.psi<PSI_MIN?'psilo':''}">${psiTxt(i.psi)}</b>`:''}</span><span><i class="dot" style="background:var(--blue2)"></i>${i.full} standby (isi)</span><span><i class="dot" style="border:2px solid var(--blue2)"></i>${i.empty} kosong</span></div>`:'';
 return `<button class="card s-${i.s}" type="button" data-id="${i.id}" style="--c:${st[1]}"><div class="top"><b>${esc(i.n)}</b><span class="pill">${st[0]}</span></div>${tank}${ptChips(i)}${i.id==='h2'?'':`<div class="dsc">${esc(i.d)}</div>`}<div class="meta"><span class="${stale?'stl':''}"${stale?' title="Belum diperiksa lebih dari 24 jam — status alat tetap Normal"':''}>${stale?'<i></i>':''}Dicek ${ago(i.t)}</span><span>${esc(i.by)}</span></div></button>`;
}
function renderAcct(){$('#acct').innerHTML=(instEvt?'<button class="hbtn" type="button" id="inst">Pasang aplikasi</button>':'')+`${me&&me.admin?'<button class="hbtn" type="button" id="akses">Kelola akses</button>':''}<button class="hbtn${me?'':' pri'}" type="button" id="mode">${me?'Keluar ('+esc(me.n)+')':'Masuk teknisi'}</button>`}
let instEvt=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();instEvt=e;if(ready)renderAcct()});addEventListener('appinstalled',()=>{instEvt=null;if(ready)renderAcct();toast('Aplikasi terpasang')});
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
document.addEventListener('toggle',e=>{const d=e.target;if(d.classList&&d.classList.contains('grp'))grOpen[d.dataset.g]=d.open},true);
if(innerWidth<900){const cd=document.getElementById('caldet');if(cd)cd.open=false}
const TABS=['peralatan','statistik','log'];let tab=TABS.includes(location.hash.slice(1))?location.hash.slice(1):'peralatan';
function setTab(t,nav){if(!TABS.includes(t))return;tab=t;document.querySelectorAll('.panel').forEach(p=>p.hidden=p.id!=='p-'+t);document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===t));if(nav&&location.hash.slice(1)!==t){try{location.hash=t}catch(e){}}}
const GIC={utama:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5"/></svg>',konv:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/><path d="M12 9v7"/></svg>',dukung:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>'};
function renderAttn(){const L=S.items.filter(i=>i.s!=='ok').sort((a,b)=>['down','mnt','warn'].indexOf(a.s)-['down','mnt','warn'].indexOf(b.s));const el=$('#attn');if(!el)return;
 el.innerHTML=L.length?`<div class="attnbar"><div class="ah"><b>Perlu Perhatian</b><span>${L.length} alat</span></div><div class="achs">${L.map(i=>`<button type="button" class="ach" data-id="${i.id}" style="--c:${ST[i.s][1]}"><i></i><span>${esc(i.n)}</span><small>${ST[i.s][0]}</small></button>`).join('')}</div></div>`:`<div class="attnbar good"><div class="ah"><b>Semua alat normal</b><span>Tidak ada gangguan atau kerusakan</span></div></div>`}
function renderBoard(){renderAttn();
 const qq=q.trim().toLowerCase();
 const html=Object.keys(GR).map(g=>{const L=S.items.filter(i=>i.g===g&&(filt==='all'||i.s===filt)&&(!qq||(i.n+' '+i.d+' '+i.note).toLowerCase().includes(qq)));if(!L.length)return'';const cc=counts(L),A=S.items.filter(x=>x.g===g),ca=counts(A);return `<details class="grp g-${g}" data-g="${g}"${grOpen[g]===false&&!qq&&filt==='all'?'':' open'}><summary><span class="gic" aria-hidden="true">${GIC[g]}</span><span class="gtt"><b>${GR[g][0]}</b><small>${GR[g][1]}</small></span><span class="gside"><span class="gst">${['down','warn','mnt'].filter(k=>ca[k]).map(k=>`<i style="--k:${ST[k][1]}">${ca[k]} ${ST[k][0].split(' ')[0].toLowerCase()}</i>`).join('')||'<i style="--k:var(--ok)">semua normal</i>'}</span><span class="gmeter" title="${ca.ok} dari ${A.length} normal"><span class="gbar">${['ok','warn','mnt','down'].map(k=>ca[k]?`<i style="width:${ca[k]/A.length*100}%;background:${ST[k][1]}"></i>`:'').join('')}</span><em>${ca.ok}/${A.length}</em></span></span></summary><div class="board">${L.map(card).join('')}</div></details>`}).join('');
 $('#board').innerHTML=html||'<div class="empty">Tidak ada alat yang cocok dengan filter ini.</div>';
}
function renderLog(){
 $('#logf').innerHTML='<option value="all">Semua Alat</option>'+LI().map(i=>`<option value="${i.id}"${logF===i.id?' selected':''}>${esc(i.n)}</option>`).join('');
 $('#jenf').innerHTML='<option value="all">Semua Jenis Kegiatan</option>'+JK.map(k=>`<option value="${k}"${jenF===k?' selected':''}>${JN[k][0]}</option>`).join('');
 $('#dayf').innerHTML=dayF?`<button class="chip" type="button" id="clrday" aria-pressed="true" style="margin-bottom:8px">${fDay(dayF)} ✕</button>`:'';
 const L=S.logs.filter(l=>(logF==='all'||l.id===logF)&&(jenF==='all'||(JN[l.j]?l.j:'cek')===jenF)&&(!dayF||ymd(l.t)===dayF)).sort((a,b)=>b.t-a.t);
 $('#logcount').textContent=L.length+' Catatan';
 $('#logt').innerHTML=L.length?`<table class="stack"><thead><tr><th>Tanggal</th><th>Alat</th><th>Jenis</th><th>Status</th><th>Keterangan</th><th>Petugas</th>${op?'<th>Aksi</th>':''}</tr></thead><tbody>${L.slice(0,200).map(l=>{const it=byId(l.id);return `<tr><td class="t" data-l="Tanggal">${fDM(l.t)}</td><td data-l="Alat">${esc(lName(l))}</td><td data-l="Jenis"><span class="tag" style="--c:${jn(l)[1]}">${jn(l)[0]}</span></td><td data-l="Status">${l.from===l.to?`<span class="sdot"><i style="background:${ST[l.to][1]}"></i>${ST[l.to][0]}</span>`:`${ST[l.from][0]} → <b style="color:${ST[l.to][1]}">${ST[l.to][0]}</b>`}</td><td data-l="Keterangan">${esc(l.note)}${l.ed?`<div class="note-s">diubah ${esc(l.ed.n)} · ${fT(l.ed.t)}</div>`:''}${l.ph&&l.ph.length?(op?`<div class="phs">${l.ph.map((id,k)=>`<button type="button" class="pth" data-ph="${esc(id)}" data-cap="${esc((it?it.n:l.id)+' · '+fT(l.t)+' · foto '+(k+1)+'/'+l.ph.length)}" aria-label="Lihat foto ${k+1}"><img loading="lazy" src="${phUrl(id,1)}" alt=""></button>`).join('')}</div>`:`<div class="note-s">${l.ph.length} foto · masuk untuk melihat</div>`):''}</td><td data-l="Petugas">${esc(l.by)}</td>${op?`<td data-l="Aksi" class="act">${canEditLog(l)&&l.lid?`<button class="ico" type="button" data-edlog="${esc(l.lid)}" title="Ubah" aria-label="Ubah catatan">✎</button><button class="ico del" type="button" data-dellog="${esc(l.lid)}" title="Hapus" aria-label="Hapus catatan">✕</button>`:'<span class="note-s">–</span>'}</td>`:''}</tr>`}).join('')}</tbody></table>`:`<div class="empty">${dayF?'Tidak ada catatan pada '+fDay(dayF)+'.':'Belum ada catatan.'}</div>`;
}
function renderAll(){
 if(!ready)return;
 renderHero();renderDuty();renderAcct();renderFilters();$('#b-peralatan').textContent=S.items.filter(i=>i.s!=='ok').length||'';$('#b-log').textContent=S.logs.filter(l=>ymd(l.t)===ymd(Date.now())).length||'';renderBoard();renderStats();renderCal();renderLog();
 document.querySelectorAll('.op').forEach(b=>b.hidden=!op);document.querySelectorAll('.adm').forEach(b=>b.hidden=!(me&&me.admin));
 $('#upd').textContent='Diperbarui '+fT(S.updated);
 $('#foot').innerHTML=S.sample?'Contoh data — ubah setiap status sesuai kondisi alat di lapangan.':'';
 if(!document.activeElement||document.activeElement.id!=='jsonbox')$('#jsonbox').value=JSON.stringify(S);
}
function setSync(txt,ok){$('#sync').style.display='none';$('#sync').innerHTML=`<i style="background:${ok?'#7fe3a0':'#ffd36b'}"></i><span>${txt}</span>`}
async function save(msg){
 renderAll();const r=await api('save',{rev:S.rev,items:S.items,logs:S.logs,duty:S.duty});
 if(r.ok){applyServer(r.data);if(msg)toast(msg)}
 else if(r.status===409){applyServer(r.data);toast('Data baru saja diubah pengguna lain — sudah dimuat ulang, silakan ulangi.')}
 else if(r.status===401){me=null;op=false;await reload(true);toast('Sesi berakhir, silakan masuk lagi')}
 else{if(r.data.state)applyServer(r.data);else await reload(true);toast(r.data.error||'Gagal menyimpan ke server')}
}
// Riwayat ringkas: tanggal · jenis · kondisi; alat bertitik (AWOS) dipisah per titik
const rwLine=l=>`<li><span>${fD(l.t)}</span><span class="tag" style="--c:${jn(l)[1]}">${jn(l)[0]}</span><span>${esc(l.note)}</span></li>`;
function rwy(i){const A=S.logs.filter(l=>l.id===i.id).sort((a,b)=>b.t-a.t);if(!A.length)return'';
 if(!i.pts)return `<div class="rwy"><b>Riwayat Terakhir</b><ul>${A.slice(0,5).map(rwLine).join('')}</ul></div>`;
 const G=i.pts.map(p=>[p.n,A.filter(l=>l.pt===p.k)]).concat([['Seluruh titik',A.filter(l=>!l.pt)]]).filter(g=>g[1].length);
 return `<div class="rwy"><b>Riwayat Terakhir per Titik</b>${G.map(([n,L])=>`<div class="rwg"><h5>${esc(n)}</h5><ul>${L.slice(0,4).map(rwLine).join('')}</ul></div>`).join('')}</div>`}
function openItem(id){
 const i=byId(id),st=ST[i.s];
 const h2=i.id==='h2';
 if(!op){
  const L=S.logs.filter(l=>l.id===id).sort((a,b)=>b.t-a.t).slice(0,5);
  $('#frm').innerHTML=`<h4>${esc(i.n)}</h4><p class="note-s" style="margin:0">${esc(i.d)}</p><p style="margin:0"><span class="pill" style="--c:${st[1]}">${st[0]}</span></p>${h2?`<p style="margin:0">${i.inst||0} tabung terpasang${i.psi!=null?` (tekanan tersisa ${psiTxt(i.psi)})`:''} · ${i.full} standby (isi) · ${i.empty} kosong</p>`:''}${ptView(i)}${rwy(i)}<div class="row"><button class="btn" value="x">Tutup</button></div>`;
 }else{
  $('#frm').innerHTML=`<h4>Perbarui ${esc(i.n)}</h4><label>Status<select name="s">${Object.keys(ST).map(k=>`<option value="${k}"${k===i.s?' selected':''}>${ST[k][0]}</option>`).join('')}</select></label>${h2?`<div class="three four"><label>Terpasang<input name="inst" type="number" min="0" max="99" value="${i.inst||0}"></label><label>Tekanan Tersisa (psi)<input name="psi" type="number" min="0" max="10000" step="0.1" inputmode="decimal" placeholder="mis. 1500" value="${i.psi!=null?i.psi:''}"></label><label>Standby (isi)<input name="full" type="number" min="0" max="99" value="${i.full}"></label><label>Kosong<input name="empty" type="number" min="0" max="99" value="${i.empty}"></label></div>`:''}<div class="jp">${h2?'':jSel(defJ(i.s),true)}${byPick(defPick())}</div>${ptSel(i.id,'')}${ptEdit(i)}<label>Keterangan<textarea name="note" placeholder="Kondisi, tindakan, suku cadang…">${esc(i.note)}</textarea></label><label>Waktu pemeriksaan (WITA)<input name="t" type="datetime-local" value="${toInp(Date.now())}"></label>${h2?'<p class="note-s" style="margin:0">Tabung gas hanya diperbarui di tampilan utama dan tidak dicatat ke Log.</p>':phField()}<div class="row"><button class="btn" value="x" type="button" data-close>Batal</button><button class="btn pri" type="submit" value="save">Simpan</button></div>`;
  $('#frm').dataset.id=id;
 }
 $('#frm').dataset.mode=op?'edit':'view';if(op){phCur=[];phBusy=0;renderPh()}$('#dlg').showModal();
}
function openLogEdit(l){const f=$('#frm');f.dataset.mode='logedit';f.dataset.lid=l.lid;const sel=String(l.by||'').split(',').map(s=>s.trim());
 f.innerHTML=`<h4>Ubah Catatan</h4><label>Alat<select name="id">${LI().map(i=>`<option value="${i.id}"${l.id===i.id?' selected':''}>${esc(i.n)}</option>`).join('')}</select></label><div id="ptbox">${ptSel(l.id,l.pt||'')}</div><div class="jp">${jSel(JK.includes(l.j)?l.j:'cm')}${byPick(sel)}</div><label>Keterangan<textarea name="note" required>${esc(l.note)}</textarea></label><label>Waktu (WITA)<input name="t" type="datetime-local" value="${toInp(l.t)}"></label>${phField()}<p class="note-s" style="margin:0">Status tercatat: ${l.from===l.to?ST[l.to][0]:ST[l.from][0]+' → '+ST[l.to][0]} (tidak diubah di sini; hapus catatan bila statusnya salah).</p><div class="row"><button class="btn" type="button" data-close>Batal</button><button class="btn pri" type="submit">Simpan Perubahan</button></div>`;
 phCur=(l.ph||[]).slice(0,MAXPH);phBusy=0;renderPh();$('#dlg').showModal()}
function openLogDel(l){const f=$('#frm');f.dataset.mode='logdel';f.dataset.lid=l.lid;const it=byId(l.id);
 f.innerHTML=`<h4>Hapus Catatan?</h4><p style="margin:0"><b>${esc(lName(l))}</b> · ${jn(l)[0]} · ${fT(l.t)}</p><p style="margin:0">${esc(l.note)}</p><p class="note-s" style="margin:0">Petugas: ${esc(l.by)}</p>${l.from!==l.to?'<p class="note-s" style="margin:0;color:var(--warn)">Catatan ini berisi perubahan status. Menghapusnya mengubah statistik kinerja, tetapi tidak mengubah status alat saat ini.</p>':''}<div class="row"><button class="btn" type="button" data-close>Batal</button><button class="btn delbtn" type="submit">Hapus</button></div>`;
 $('#dlg').showModal()}
function openLog(){
 $('#frm').dataset.mode='log';
 $('#frm').innerHTML=`<h4>Catat Kejadian / Pemeliharaan</h4><label>Alat<select name="id">${LI().map(i=>`<option value="${i.id}"${logF===i.id?' selected':''}>${esc(i.n)}</option>`).join('')}</select></label><div id="ptbox">${ptSel(logF!=='all'?logF:LI()[0].id,'')}</div><div class="jp">${jSel(JK.includes(jenF)?jenF:'cek')}${byPick(defPick())}</div><label>Keterangan<textarea name="note" required placeholder="Mis. kalibrasi, penggantian sensor, pemadaman listrik…"></textarea></label><label>Waktu (WITA)<input name="t" type="datetime-local" value="${dayF?dayF+toInp(Date.now()).slice(10):toInp(Date.now())}"></label>${phField()}<div class="row"><button class="btn" type="button" data-close>Batal</button><button class="btn pri" type="submit">Simpan</button></div>`;
 phCur=[];phBusy=0;renderPh();$('#dlg').showModal();
}
$('#frm').addEventListener('click',e=>{if(e.target.closest('[data-close]')){if(!expBusy)$('#dlg').close();return}const x=e.target.closest('[data-phx]');if(x){phCur.splice(+x.dataset.phx,1);renderPh()}});
$('#frm').addEventListener('input',()=>expCount());
$('#frm').addEventListener('change',e=>{expCount();
 if(e.target.name==='phfile'){const room=MAXPH-phCur.length-phBusy,fs=[...e.target.files].slice(0,Math.max(0,room));if(e.target.files.length>room)toast(`Maksimal ${MAXPH} foto per catatan`);e.target.value='';
  fs.forEach(fl=>{phBusy++;renderPh();uploadPhoto(fl).then(id=>{phCur.push(id)}).catch(err=>toast(err.message||'Gagal mengunggah foto')).finally(()=>{phBusy--;renderPh()})});return}
 if(e.target.name==='fmt'){const n=$('#expnote'),c=$('#frm [name=foto]');if(n)n.textContent=EXPNOTE[e.target.value];if(c){c.disabled=false}}if(e.target.name==='by'&&e.target.checked&&$('#frm').querySelectorAll('[name=by]:checked').length>4){e.target.checked=false;toast('Maksimal 4 petugas')}if(e.target.name==='s'){const j=$('#frm [name=j]');if(j)j.value=defJ(e.target.value)}if(e.target.name==='tk'&&$('#frm').dataset.mode==='report'){const P=repPref(),v=(P.full&&P.full[e.target.value])||TEK[e.target.value];$('#frm [name=full]').value=v[0];$('#frm [name=nip]').value=v[1]}if(e.target.name==='id'){const b=$('#ptbox');if(b)b.innerHTML=ptSel(e.target.value,'')}});
$('#frm').addEventListener('submit',e=>{
 const f=$('#frm'),m=f.dataset.mode;if(m==='view')return;e.preventDefault();
 if(m==='report'){runReport(f);return}
 if(m==='export'){const fd=new FormData(f);runExport({d0:fd.get('d0'),d1:fd.get('d1'),id:fd.get('id'),j:fd.get('j'),fmt:fd.get('fmt')||'pdf',foto:!!fd.get('foto')});return}
 if(phBusy&&m!=='akses'&&m!=='logdel'){toast('Tunggu, foto masih diunggah…');return}
 if(m==='akses'){if(!me||!me.admin)return;const fd=new FormData(f),T=S.techs||[],bad=[];const chk=v=>/^\d{4,6}$/.test(v);
  const nu={};T.forEach((n,k)=>{const v=(fd.get('pin_'+k)||'').trim();if(v){chk(v)?nu[n]=v:bad.push(n)}});const va=(fd.get('pin_admin')||'').trim();if(va&&!chk(va))bad.push('Admin');
  if(bad.length){toast('PIN harus 4–6 angka: '+bad.join(', '));return}
  api('auth',{pins:nu,adminPin:va,dutyPerm:fd.getAll('perm').filter(n=>T.includes(n))}).then(r=>{if(r.ok){$('#dlg').close();applyServer(r.data);toast('Akses diperbarui')}else toast(r.data.error||'Gagal menyimpan akses')});return}
 if(m==='logdel'){api('logDelete',{lid:f.dataset.lid}).then(r=>{if(r.ok){$('#dlg').close();applyServer(r.data);toast('Catatan dihapus')}else{toast(r.data.error||'Gagal menghapus');if(r.data.state)applyServer(r.data)}});return}
 const d=Object.fromEntries(new FormData(f));const P=new FormData(f).getAll('by').slice(0,4);if(!P.length){toast('Pilih minimal 1 teknisi on duty');return}d.by=P.join(', ');
 if(m==='logedit'){if(!d.note.trim()){toast('Keterangan tidak boleh kosong');return}api('logEdit',{lid:f.dataset.lid,id:d.id,pt:d.pt||'',j:d.j,note:d.note.trim(),t:fromInp(d.t),by:d.by,ph:phCur.slice(0,MAXPH)}).then(r=>{if(r.ok){$('#dlg').close();applyServer(r.data);toast('Catatan diperbarui')}else{toast(r.data.error||'Gagal menyimpan');if(r.data.state)applyServer(r.data)}});return}
 if(m==='edit'){const i=byId(f.dataset.id),from=i.s,t=fromInp(d.t);
  Object.assign(i,{s:d.s,note:d.note.trim(),by:d.by.trim()||'Teknisi',t});
  const sch=[],spt=new Set();if(i.pts){const ym=ymd(Date.now()).slice(0,7);i.pts.forEach((p,pi)=>p.sensors.forEach((x,xi)=>{const v=d[`sc_${pi}_${xi}`];if(v&&KD[v]&&v!==x.c){sch.push(`${p.n} · ${x.n}: ${x.c} → ${v}`);spt.add(p.k);x.c=v;x.h=Object.assign({},x.h,{[ym]:v})}}))}
  let extra='';if(i.id==='h2'){const ni=Math.max(0,+d.inst||0),nf=Math.max(0,+d.full||0),ne=Math.max(0,+d.empty||0),np=String(d.psi??'').trim()===''?null:Math.max(0,Math.min(10000,Math.round(+String(d.psi).replace(',','.')*10)/10||0));
   const ch=[];if(ni!==(i.inst||0)||nf!==i.full||ne!==i.empty)ch.push(`Tabung: ${ni} terpasang, ${nf} standby, ${ne} kosong`);if(np!==(i.psi??null))ch.push(np==null?'Tekanan tabung terpasang dikosongkan':`Tekanan tabung terpasang: ${psiTxt(np)}`);extra=ch.join('; ');
   i.inst=ni;i.full=nf;i.empty=ne;if(np==null)delete i.psi;else i.psi=np}
  // "Tidak dicatat di log": hanya status alat yang diperbarui; perubahan status tetap dicatat agar statistik benar
  let jj=d.j||'';if(!jj&&from!==d.s)jj=d.s==='ok'?'cm':d.s==='mnt'?'pm':'gangguan';if(!jj&&sch.length)jj='cm';
  if(NOLOG.has(i.id)||!jj){save(`${i.n} diperbarui`)}else{
  S.logs.push({lid:newId(),t,id:i.id,j:jj,from,to:d.s,ph:phCur.slice(0,MAXPH),note:[extra,sch.length?'Kondisi sensor: '+sch.join('; '):'',i.note].filter(Boolean).join(' — ')||(from!==d.s?'Perubahan status':'Pemeriksaan rutin'),by:i.by,...(d.pt?{pt:d.pt}:spt.size===1?{pt:[...spt][0]}:{})});
  save(`${i.n} diperbarui`)}
 }else{const i=byId(d.id);if(!d.note.trim())return;S.logs.push({lid:newId(),t:fromInp(d.t),id:d.id,...(d.pt?{pt:d.pt}:{}),j:d.j,ph:phCur.slice(0,MAXPH),from:i.s,to:i.s,note:d.note.trim(),by:d.by.trim()||'Teknisi'});save('Catatan ditambahkan')}
 $('#dlg').close();
});
document.addEventListener('click',e=>{
 const tb=e.target.closest('[data-tab]');if(tb){setTab(tb.dataset.tab,true);return}
 const mi=e.target.closest('.mi');if(mi){const m=mi.closest('details.menu');if(m)m.removeAttribute('open')}
 if(!e.target.closest('details.menu'))document.querySelectorAll('details.menu[open]').forEach(m=>m.removeAttribute('open'));
 const sd=e.target.closest('[data-sd]');if(sd){openStatDetail(sd.dataset.sd);return}
 const sf=e.target.closest('[data-sf]');if(sf){statF=sf.dataset.sf;renderStats();if(sf.classList.contains('amore'))$('#statfil').scrollIntoView({behavior:'smooth',block:'start'});return}
 const sm=e.target.closest('[data-sm]');if(sm){const y=+statKey.slice(0,4),m=+statKey.slice(5,7)-1+(+sm.dataset.sm),dt=new Date(Date.UTC(y,m,1)),k=dt.getUTCFullYear()+'-'+p2(dt.getUTCMonth()+1);if(k<=ymd(Date.now()).slice(0,7)){statKey=k;renderStats()}return}
 const gl=e.target.closest('[data-golog]');if(gl){$('#dlg').close();logF=gl.dataset.golog;dayF='';setTab('log',true);renderLog();return}
 const pv=e.target.closest('[data-ph]');if(pv){$('#lbimg').src=phUrl(pv.dataset.ph);$('#lbcap').textContent=pv.dataset.cap||'';$('#lb').showModal();return}
 if(e.target.id==='lbx'){$('#lb').close();$('#lbimg').removeAttribute('src');return}
 if(e.target.closest('#exp')){openExport();return}
 if(e.target.closest('#rep')||e.target.closest('#rep2')){openReport();return}
 const c=e.target.closest('.card,.ach');if(c)return openItem(c.dataset.id);
 const f=e.target.closest('[data-f]');if(f){filt=f.dataset.f;renderHero();renderFilters();renderBoard();return}
 if(e.target.id==='mode'){if(op){api('logout',{}).then(()=>{op=false;me=null;renderAll();toast('Anda sudah keluar')})}else{$('#who').innerHTML=(S.techs||[]).concat('Admin').map(n=>`<option>${esc(n)}</option>`).join('');$('#pin').value='';$('#pinmsg').style.color='';$('#pinmsg').textContent='Masuk sebagai teknisi untuk mengubah data. Izin mengubah teknisi on duty diatur oleh Admin.';$('#pindlg').showModal()}}
 if(e.target.id==='akses'&&me&&me.admin)openAkses();
 if(e.target.id==='inst'&&instEvt){instEvt.prompt();instEvt.userChoice.finally(()=>{instEvt=null;renderAcct()})}
 if(e.target.id==='pinx')$('#pindlg').close();
 if(e.target.id==='addlog')openLog();
 const el=e.target.closest('[data-edlog]');if(el){const l=S.logs.find(x=>x.lid===el.dataset.edlog);if(l)openLogEdit(l);return}
 const dl=e.target.closest('[data-dellog]');if(dl){const l=S.logs.find(x=>x.lid===dl.dataset.dellog);if(l)openLogDel(l);return}
 if(e.target.id==='dlrep')download(`laporan-kinerja-${statKey}.txt`,reportText(),'text/plain;charset=utf-8');
 if(e.target.id==='dlstat')download(`kinerja-alat-${statKey}.csv`,'\ufeff'+statCSV(),'text/csv;charset=utf-8');
 if(e.target.id==='dlcsv')download(`log-peralatan-${ymd(Date.now())}.csv`,'\ufeff'+logCSV(),'text/csv;charset=utf-8');
 if(e.target.id==='copyrep')copyText(reportText()).then(()=>toast('Laporan disalin — tempel ke Word/WhatsApp'),()=>toast('Browser menolak menyalin'));
 if(e.target.id==='copystat')copyText(statCSV()).then(()=>toast('Tabel disalin — tempel ke Excel/Sheets'),()=>toast('Browser menolak menyalin'));
 const du=e.target.closest('[data-duty]');if(du){if(!canDuty()){toast('Tidak punya izin mengubah teknisi on duty');return}const n=du.dataset.duty,D=S.duty=(S.duty||[]).slice();const x=D.indexOf(n);x<0?D.push(n):D.splice(x,1);S.dutyBy={n:me.n,t:Date.now()};save(D.length?'On duty: '+D.join(', '):'Belum ada teknisi on duty');return}
 const cv=e.target.closest('[data-cal]');if(cv){const v=+cv.dataset.cal;if(v===0){setToday();dayF=ymd(Date.now())}else{calM+=v;if(calM<0){calM=11;calY--}if(calM>11){calM=0;calY++}}renderCal();renderLog();return}
 const dy=e.target.closest('[data-day]');if(dy){dayF=dayF===dy.dataset.day?'':dy.dataset.day;renderCal();renderLog();return}
 if(e.target.id==='clrday'){dayF='';renderCal();renderLog()}
 if(e.target.closest('#copycsv')){copyText(op?logCSV():logCSVof(S.logs.slice().sort((a,b)=>b.t-a.t),false)).then(()=>toast('CSV disalin — tempel ke Excel/Sheets'),()=>toast('Browser menolak menyalin'))}
 if(e.target.id==='copyjson')copyText(JSON.stringify(S)).then(()=>toast('JSON disalin'),()=>{$('#jsonbox').select();toast('Pilih teks lalu salin manual')});
 if(e.target.id==='impjson'){try{const d=JSON.parse($('#jsonbox').value);if(!Array.isArray(d.items)||!Array.isArray(d.logs))throw 0;const r=S.rev;if(!me||!me.admin){toast('Hanya Admin yang bisa impor');return}api('import',{state:d}).then(x=>{if(x.ok){applyServer(x.data);toast('Data diimpor')}else toast(x.data.error||'Gagal impor')})}catch(_){toast('JSON tidak valid')}}
});
$('#pinfrm').addEventListener('submit',async e=>{e.preventDefault();const w=$('#who').value,r=await api('login',{user:w,pin:$('#pin').value});if(r.ok){$('#pindlg').close();await reload(true);toast(`Masuk sebagai ${w}`+(canDuty()?' · boleh ubah on duty':''))}else{$('#pinmsg').textContent=r.data.error||'Gagal masuk';$('#pinmsg').style.color='var(--down)'}});
document.addEventListener('input',e=>{if(e.target.id==='q'){q=e.target.value;renderBoard()}});
$('#statm').addEventListener('change',e=>{statKey=e.target.value;renderStats()});
$('#statsort').addEventListener('change',e=>{statSort=e.target.value;renderStats()});
$('#logf').addEventListener('change',e=>{logF=e.target.value;renderLog()});
$('#jenf').addEventListener('change',e=>{jenF=e.target.value;renderLog()});
setToday();setTab(tab);addEventListener('hashchange',()=>setTab(location.hash.slice(1)));tick();setInterval(tick,1000);setInterval(()=>{if(ready)renderBoard()},60000);
reload();setInterval(()=>{if(!document.hidden)reload()},15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)reload(true)});
}
