const $=s=>document.querySelector(s),rp=v=>'Rp '+(v||0).toLocaleString('id-ID'),n=(a,f)=>a.filter(f).length;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C=window.FD_CONFIG,S=C.STATUS,sb=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_ANON_KEY);
const OL={placed:'Pesanan Masuk',preparing:'Disiapkan',ready:'Menunggu Drone',pickup:'Dijemput Drone',delivering:'Dikirim',delivered:'Selesai',cancelled:'Dibatalkan'},DL={standby:'Standby',flying:'Terbang',charging:'Charging',maintenance:'Perbaikan'};
const lab=(m,L,r)=>{const k=Object.keys(m).find(k=>String(m[k]).toLowerCase()==String(r).toLowerCase());return k?L[k]:esc(r)};
const pay=r=>/paid|success|settle|lunas/i.test(r)?'Lunas':/pend|unpaid|wait/i.test(r)?'Pending':esc(r);
const B={Selesai:'ok',Lunas:'ok',Aktif:'ok',Standby:'ok',Online:'ok',Normal:'ok',Buka:'ok',Dikirim:'run','Dijemput Drone':'run',Terbang:'run',Dijadwalkan:'run',Info:'run','Menunggu Drone':'wait','Pesanan Masuk':'wait',Disiapkan:'wait',Charging:'wait',Peringatan:'wait',Pending:'wait',Ditangani:'wait',Perbaikan:'bad',Kritis:'bad',Terbuka:'bad',Dibatalkan:'bad',Gagal:'bad',Nonaktif:'bad',Penuh:'bad'};
const bd=t=>`<span class="b ${B[t]||'wait'}">${t}</span>`;
const tb=(h,r)=>`<div class="tw"><table><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${r.map(a=>`<tr>${a.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const hd=(t,s,a='')=>`<div class="ph"><div><h1>${t}</h1><p>${s}</p></div><div>${a}</div></div>`;
const kp=(l,v,s,c='')=>`<div class="k ${c}"><small>${l}</small><b>${v}</b><span>${s}</span></div>`;
const bat=b=>`<i class="bt"><i class="${b<30?'lo':''}" style="width:${b}%"></i></i>${Math.round(b)}%`;
const now=()=>new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}).replace('.',':');
const T=(t,s,h,r)=>hd(t,s)+`<div class="c">${tb(h,r)}</div>`;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2800)}

// ===== State (diisi dari Supabase) =====
let M={},D=[],O=[],MI=[],US=[],UID='',me='Super Admin',authed=false,cur='dashboard',PJ=()=>[50,30],lastPush=0;
const LG=[],dismissed=new Set(),L=m=>LG.unshift([now(),me,m]);
const ord=c=>O.find(o=>o.id==c),dr=c=>D.find(d=>d.id==c),mn=id=>M[id]?M[id].n:'–';
const km=(a,b,c,d)=>{const r=Math.PI/180;return 6371*Math.hypot((c-a)*r,(d-b)*r*Math.cos((a+c)/2*r))};
const w=async p=>{const r=await p;if(r.error){toast('Gagal menyimpan: '+r.error.message);throw r.error}return r};

async function load(uid){
  const q=t=>sb.from(t).select('*'),R=await Promise.all([q('merchants'),q('menu_items'),q('transactions').order('created_at',{ascending:false}).limit(200),q('fleet_drones').order('code'),q('users')]);
  const e=R.find(r=>r.error);if(e){toast('Gagal memuat data: '+e.error.message);return}
  const [m,mi,t,d,u]=R.map(r=>r.data),pv=Object.fromEntries(D.map(x=>[x.u,x]));
  M=Object.fromEntries(m.map(x=>[x.id,{n:esc(x.name),lat:x.lat,lng:x.lng,ad:esc(x.address),em:esc(x.emoji),on:x.is_active}]));
  MI=mi.map(x=>({n:esc(x.name),m:x.merchant_id,p:x.price,c:esc(x.category),av:x.is_available}));
  US=u.map(x=>({id:x.id,n:esc(x.full_name||'Tanpa nama'),ph:esc(x.phone),at:x.created_at}));
  const un=Object.fromEntries(US.map(x=>[x.id,x.n]));
  D=d.map(x=>({u:x.id,id:esc(x.code),s:lab(S.drone,DL,x.status),b:x.battery,lat:x.lat,lng:x.lng,hl:x.home_lat,hg:x.home_lng,tu:x.task_transaction_id}));
  const dc=Object.fromEntries(D.map(x=>[x.u,x.id]));
  O=t.map(x=>({u:x.id,id:esc(x.code),c:un[x.user_id]||'–',uid:x.user_id,m:x.merchant_id,t:[x.destination_lat,x.destination_lng],a:x.total,s:lab(S.order,OL,x.status),p:pay(x.payment_status),pm:esc(x.payment_method),d:dc[x.drone_id]||''}));
  const oc=Object.fromEntries(O.map(x=>[x.u,x.id]));
  D.forEach(x=>{x.o=oc[x.tu]||'';const p=pv[x.u];if(C.SIMULATE&&p&&p.s=='Terbang'&&x.s=='Terbang'){x.lat=p.lat;x.lng=p.lng;x.b=p.b}});
  const self=US.find(x=>x.id==uid);if(self){me=self.n;$('#mn').textContent=me}
}

// ===== Peta: lat/lng -> koordinat SVG =====
function proj(){const p=[];Object.values(M).forEach(m=>p.push([m.lat,m.lng]));D.forEach(d=>p.push([d.hl,d.hg]));O.filter(o=>!['Selesai','Dibatalkan'].includes(o.s)).forEach(o=>p.push(o.t));if(!p.length)p.push([0,0]);
  const la=p.map(a=>a[0]),lo=p.map(a=>a[1]),a0=Math.min(...la),a1=Math.max(...la),o0=Math.min(...lo),o1=Math.max(...lo),k=Math.cos((a0+a1)/2*Math.PI/180),sc=Math.min(86/Math.max((o1-o0)*k,.004),46/Math.max(a1-a0,.004)),cx=(o0+o1)/2,cy=(a0+a1)/2;
  PJ=(lat,lng)=>[50+(lng-cx)*k*sc,30-(lat-cy)*sc]}
function map(){proj();let s=`<svg class="mp" viewBox="0 0 100 60" role="img" aria-label="Peta udara"><defs><pattern id="g" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width=".2"/></pattern></defs><rect width="100" height="60" fill="url(#g)"/>`;
  Object.values(M).forEach(m=>{const[x,y]=PJ(m.lat,m.lng);s+=`<rect class="mer" x="${x-2}" y="${y-2}" width="4" height="4" rx="1"/><text class="t" x="${x}" y="${y+6}">${m.n}</text>`});
  D.filter(d=>d.s=='Terbang'&&ord(d.o)).forEach(d=>{const o=ord(d.o),[x,y]=PJ(d.lat,d.lng),[tx,ty]=PJ(...o.t);s+=`<line class="rt" x1="${x}" y1="${y}" x2="${tx}" y2="${ty}"/><circle class="dst" cx="${tx}" cy="${ty}" r="1.3"/><circle class="dr" cx="${x}" cy="${y}" r="2"/><text class="t" x="${x}" y="${y-3}" style="fill:#fff">${d.id}</text>`});
  D.filter(d=>d.s=='Perbaikan').forEach(d=>{const[x,y]=PJ(d.lat,d.lng);s+=`<circle class="x" cx="${x}" cy="${y}" r="1.4"/><text class="t" x="${x}" y="${y-2.5}">${d.id}</text>`});return s+'</svg>'}

function ordTbl(act,l=O){return tb(['Order','Pelanggan','Mitra','Total','Status','Bayar','Drone'],l.map(o=>{let a=o.d||'–';
  if(act&&o.s=='Menunggu Drone'){const r=D.filter(d=>d.s=='Standby'&&d.b>=30);a=r.length?`<select>${r.map(d=>`<option>${d.id}</option>`).join('')}</select> <button class="btn pri" data-c="${o.id}" onclick="asg(this)">Tugaskan</button>`:'Tidak ada drone siap'}
  else if(act&&['Pesanan Masuk','Disiapkan'].includes(o.s))a=`<button class="btn" data-c="${o.id}" onclick="rdy(this.dataset.c)">Tandai siap</button>`;
  return[o.id,o.c,mn(o.m),rp(o.a),bd(o.s),bd(o.p),a]}))}
const incs=()=>D.filter(d=>d.b<20&&!dismissed.has(d.id)).map(d=>({id:'BAT-'+d.id,d:d.id,sev:d.s=='Terbang'?'Kritis':'Peringatan',t:`Baterai ${d.id} tinggal ${Math.round(d.b)}%`}));
const incList=()=>incs().map(i=>`<div class="li">${bd(i.sev)} <b>${i.id}</b><p>${i.t}</p></div>`).join('')||'<p>Tidak ada insiden terbuka.</p>';
const prog=o=>{if(o.s=='Selesai')return 100;const d=dr(o.d),m=M[o.m];if(!d||!m)return 0;const tot=km(m.lat,m.lng,...o.t)||1;return Math.max(0,Math.min(100,Math.round(100*(1-km(d.lat,d.lng,...o.t)/tot))))};

const P={
dashboard:()=>hd('Dashboard Operasi','Ringkasan pusat kendali FoodDrone, sektor CGK-01','<a class="btn pri" href="#orders">Kelola pesanan</a>')
+`<div class="g k4">${kp('Pesanan aktif',n(O,o=>!['Selesai','Dibatalkan'].includes(o.s)),n(O,o=>o.s=='Menunggu Drone')+' menunggu drone')}${kp('Drone mengudara',n(D,d=>d.s=='Terbang'),'dari '+D.length+' unit')}${kp('Standby di dock',n(D,d=>d.s=='Standby'),n(D,d=>d.s=='Charging')+' sedang charging')}${kp('Insiden terbuka',incs().length,'perlu tindakan','bad')}${kp('Airspace','Clear','Sektor CGK-01 · mesh 99,98%','hot')}</div>`
+`<div class="g two"><div class="c"><h3>Peta udara langsung</h3>${map()}</div><div class="c"><h3>Insiden aktif</h3>${incList()}<p style="margin-top:12px"><a class="btn" href="#incidents">Buka insiden</a></p></div></div><div class="c"><h3>Pesanan terbaru</h3>${ordTbl(false,O.slice(0,6))}</div>`,
live:()=>hd('Live Monitoring','Posisi drone diperbarui setiap detik')+`<div class="g two"><div class="c">${map()}</div><div class="c"><h3>Drone mengudara</h3>${D.filter(d=>d.s=='Terbang'&&ord(d.o)).map(d=>{const o=ord(d.o);return `<div class="li"><b>${d.id}</b> ${bd('Terbang')}<p>${o.id} ke ${o.c} · sisa ${km(d.lat,d.lng,...o.t).toFixed(1)} km</p>${bat(d.b)}</div>`}).join('')||'<p>Belum ada drone yang terbang. Tugaskan drone di Order Management.</p>'}</div></div>`,
orders:()=>hd('Order Management','Pesanan masuk dan penugasan drone')+`<div class="c">${ordTbl(true)}</div>`,
delivery:()=>T('Delivery Management','Status pengiriman yang sedang dan sudah berjalan',['Order','Drone','Rute','Progres','Status'],O.filter(o=>o.d).slice(0,30).map(o=>[o.id,o.d,mn(o.m)+' → '+o.c,`<i class="bt" style="width:90px"><i style="width:${prog(o)}%"></i></i>${prog(o)}%`,bd(o.s)])),
fleet:()=>T('Drone Fleet','Status, baterai, dan penugasan armada',['Drone','Status','Baterai','Order','Aksi'],D.map(d=>[d.id,bd(d.s),bat(d.b),d.o||'–',d.s=='Terbang'?'–':`<button class="btn" data-c="${d.id}" onclick="fl(this.dataset.c)">${d.s=='Perbaikan'?'Aktifkan':'Kirim ke perawatan'}</button>`])),
incidents:()=>hd('Incident Management','Dibuat otomatis dari data armada (baterai di bawah 20%)')+(incs().map(i=>`<div class="c row"><div>${bd(i.sev)} ${bd('Terbuka')}<h3 style="margin-top:6px">${i.id} · ${i.t}</h3><p>Drone ${i.d}</p></div><div>${dr(i.d).s=='Terbang'?`<button class="btn" data-c="${i.d}" onclick="swp(this.dataset.c)">Ganti drone</button> `:''}<button class="btn pri" data-c="${i.d}" onclick="fin(this.dataset.c)">Selesaikan</button></div></div>`).join('')||'<div class="c"><p>Tidak ada insiden terbuka.</p></div>'),
users:()=>T('User Management','Akun pelanggan',['Nama','Telepon','Pesanan','Bergabung'],US.map(u=>[u.n,u.ph||'–',n(O,o=>o.uid==u.id),new Date(u.at).toLocaleDateString('id-ID')])),
merchants:()=>T('Merchant Management','Restoran dan mitra dock',['Mitra','Alamat','Menu','Status'],Object.entries(M).map(([id,m])=>[(m.em+' '+m.n).trim(),m.ad||'–',n(MI,x=>x.m==id),bd(m.on?'Aktif':'Nonaktif')])),
products:()=>T('Product Management','Menu semua mitra',['Menu','Mitra','Kategori','Harga','Status'],MI.map(x=>[x.n,mn(x.m),x.c||'–',rp(x.p),bd(x.av?'Aktif':'Nonaktif')])),
payments:()=>T('Payment Management','Pembayaran dari tabel transaksi',['Order','Metode','Jumlah','Status'],O.map(o=>[o.id,o.pm||'–',rp(o.a),bd(o.p)])),
operators:()=>T('Operator Management','Tim yang menjaga operasi',['Nama','Peran','Shift','Status'],[['Bambang Sudirgo','Chief Flight Ops','Pagi',bd('Online')],['Raffi A.','Dispatcher','Pagi',bd('Online')],['Bagus E.','Teknisi','Siang',bd('Standby')],['Javariau B.','Operator drone','Malam',bd('Standby')]]),
routes:()=>T('Flight Route Management','Koridor udara dan kapasitasnya',['Kode','Koridor','Ketinggian','Beban','Status'],[['B4','Cengkareng – Pluit','80–120 m',bat(80),bd('Aktif')],['B2','Tangerang – Hub Barat','60–90 m',bat(55),bd('Aktif')],['K3','Pantai Indah Kapuk','45–70 m',bat(30),bd('Peringatan')],['S1','Sudirman Central','90–110 m',bat(90),bd('Aktif')]]),
docks:()=>T('Dock &amp; Charging Station','Slot dan charger di setiap hub',['Dock','Lokasi','Slot terpakai','Charger','Status'],[['Dock 01','Pluit','3 / 4','4 aktif',bd('Aktif')],['Dock 02','Malioboro','2 / 4','3 aktif',bd('Aktif')],['Dock 03','Central Hub','4 / 4','4 aktif',bd('Penuh')]]),
maintenance:()=>T('Maintenance','Jadwal perawatan armada',['Drone','Pekerjaan','Jadwal','Teknisi','Status'],[['SB-044','Bersihkan sensor LiDAR','Hari ini','Bagus E.',bd('Ditangani')],['SB-056','Ganti paket baterai','17 Des','Bagus E.',bd('Dijadwalkan')],['SB-082','Cek balancing baling-baling','20 Des','Rayhan S.',bd('Dijadwalkan')]]),
reports:()=>hd('Reports &amp; Analytics','Performa operasi 7 hari terakhir')+`<div class="g k4">${kp('Ketepatan waktu','94%','naik 2% dari minggu lalu')}${kp('Rata-rata ETA','8,4 mnt','radius 1–5 km')}${kp('Misi berhasil','91%','tanpa insiden')}${kp('Omzet 7 hari',rp(2400000),'simulasi')}</div><div class="c"><h3>Pesanan per hari</h3><div class="bars">${[38,45,41,52,60,48,56].map((v,i)=>`<div><b>${v}</b><i style="height:${v*2.4}px"></i><small>${['Rab','Kam','Jum','Sab','Min','Sen','Sel'][i]}</small></div>`).join('')}</div></div>`,
roles:()=>T('Roles &amp; Permissions','Hak akses tiap peran',['Modul','Super Admin','Dispatcher','Teknisi','Finance'],[['Dashboard &amp; Live','✓','✓','✓','–'],['Pesanan &amp; pengiriman','✓','✓','–','✓'],['Armada &amp; dock','✓','–','✓','–'],['Insiden','✓','✓','✓','–'],['Pembayaran','✓','–','–','✓'],['Pengguna &amp; peran','✓','–','–','–'],['Pengaturan sistem','✓','–','–','–']]),
logs:()=>T('Activity Logs','Jejak aktivitas admin dan sistem',['Waktu','Pelaku','Aktivitas'],LG),
settings:()=>hd('System Settings','Parameter terbang yang dikirim ke seluruh armada')+`<div class="c"><div class="st"><span>Kecepatan maksimal (km/jam)</span><input type="number" value="55"></div><div class="st"><span>Ketinggian minimum / maksimum (m)</span><span><input type="number" value="45" style="width:80px"> <input type="number" value="90" style="width:80px"></span></div><div class="st"><span>Baterai minimal sebelum landing (%)</span><input type="number" value="30"></div><div class="st"><span>Muatan maksimal (kg)</span><input type="number" value="3.5" step=".1"></div><div class="st"><span>Auto-reroute saat angin kencang</span><input type="checkbox" checked></div><div class="st"><span>Mode pembayaran demo</span><input type="checkbox" checked></div><p style="margin-top:14px"><button class="btn pri" onclick="L('Menerapkan konfigurasi baru ke seluruh armada');toast('Konfigurasi diterapkan ke '+D.length+' drone')">Terapkan konfigurasi</button></p></div>`
};
const N=[['Operasi',[['dashboard','Dashboard'],['live','Live Monitoring'],['orders','Order Management'],['delivery','Delivery Management'],['incidents','Incident Management']]],['Armada',[['fleet','Drone Fleet'],['docks','Dock &amp; Charging'],['routes','Flight Routes'],['maintenance','Maintenance'],['operators','Operators']]],['Bisnis',[['users','Users'],['merchants','Merchants'],['products','Products'],['payments','Payments']]],['Sistem',[['reports','Reports'],['roles','Roles &amp; Permissions'],['logs','Activity Logs'],['settings','Settings']]]];
function render(){const h=location.hash.slice(1);cur=P[h]?h:'dashboard';$('#nav').innerHTML=N.map(g=>`<h6>${g[0]}</h6>`+g[1].map(i=>`<a href="#${i[0]}" class="${i[0]==cur?'on':''}">${i[1]}</a>`).join('')).join('');$('#pg').innerHTML=P[cur]();$('#tt').innerHTML=N.flatMap(g=>g[1]).find(i=>i[0]==cur)[1];document.body.classList.remove('nv')}

// ===== Aksi admin -> tulis ke Supabase =====
const iso=()=>new Date().toISOString();
async function refresh(){await load(UID);render()}
async function asg(b){const o=ord(b.dataset.c),d=dr(b.previousElementSibling.value),t=iso();
  try{await w(sb.from('transactions').update({drone_id:d.u,status:S.order.delivering,pickup_at:t,delivering_at:t}).eq('id',o.u));
  await w(sb.from('fleet_drones').update({status:S.drone.flying,task_transaction_id:o.u,lat:M[o.m].lat,lng:M[o.m].lng,updated_at:t}).eq('id',d.u))}catch(e){return}
  L(`Menugaskan ${d.id} untuk ${o.id}`);toast(`${d.id} ditugaskan untuk ${o.id}`);refresh()}
async function rdy(c){const o=ord(c);try{await w(sb.from('transactions').update({status:S.order.ready,ready_at:iso()}).eq('id',o.u))}catch(e){return}L(`Menandai ${c} siap diambil drone`);refresh()}
async function fl(c){const d=dr(c),to=d.s=='Perbaikan'?'standby':'maintenance';try{await w(sb.from('fleet_drones').update({status:S.drone[to],updated_at:iso()}).eq('id',d.u))}catch(e){return}L(`Mengubah status ${c}`);refresh()}
function fin(c){dismissed.add(c);L('Menyelesaikan insiden '+c);toast('Insiden '+c+' selesai');render()}
async function swp(c){const d=dr(c),r=D.find(x=>x.s=='Standby'&&x.b>=60);if(!r)return toast('Tidak ada drone standby yang siap');const t=iso();
  try{await w(sb.from('fleet_drones').update({status:S.drone.flying,task_transaction_id:d.tu,lat:d.lat,lng:d.lng,updated_at:t}).eq('id',r.u));
  await w(sb.from('fleet_drones').update({status:S.drone.maintenance,task_transaction_id:null,updated_at:t}).eq('id',d.u));
  await w(sb.from('transactions').update({drone_id:r.u}).eq('id',d.tu))}catch(e){return}
  L(`Mengganti ${d.id} dengan ${r.id} untuk ${d.o}`);toast(`${r.id} melanjutkan pengiriman ${d.o}`);refresh()}

// ===== Simulasi gerak drone (opsional, lihat config.js) =====
async function finish(d,o){d.s='Standby';o.s='Selesai';const t=iso(),ch=d.b<30;d.o='';d.lat=d.hl;d.lng=d.hg;if(ch)d.s='Charging';LG.unshift([now(),'Sistem',`${o.id} mendarat, ${d.id} kembali ke dock`]);
  await sb.from('transactions').update({status:S.order.delivered,delivered_at:t}).eq('id',o.u);
  await sb.from('fleet_drones').update({status:ch?S.drone.charging:S.drone.standby,task_transaction_id:null,lat:d.hl,lng:d.hg,battery:Math.round(d.b),updated_at:t}).eq('id',d.u)}
function sim(){const st=C.SIM_SPEED*55/3600;D.filter(d=>d.s=='Terbang'&&ord(d.o)).forEach(d=>{const o=ord(d.o),l=km(d.lat,d.lng,...o.t);d.b=Math.max(0,d.b-.08);if(l<=st+.03)finish(d,o);else{const f=st/l;d.lat+=(o.t[0]-d.lat)*f;d.lng+=(o.t[1]-d.lng)*f}});
  if(Date.now()-lastPush>3000){lastPush=Date.now();D.filter(d=>d.s=='Terbang').forEach(d=>sb.from('fleet_drones').update({lat:d.lat,lng:d.lng,battery:Math.round(d.b),updated_at:iso()}).eq('id',d.u).then(()=>{}))}}
setInterval(()=>{if(!authed)return;$('#clk').textContent='Airspace clear · '+now()+' WIB';if(C.SIMULATE)sim();if(['dashboard','live','delivery','fleet'].includes(cur))$('#pg').innerHTML=P[cur]()},1000);
setInterval(async()=>{if(!authed)return;await load(UID);if(document.activeElement.tagName!='SELECT'&&['orders','incidents','users','merchants','products','payments'].includes(cur))render()},8000);
addEventListener('hashchange',()=>authed&&render());

// ===== Login (Supabase Auth) + cek Super Admin =====
async function gate(){const{data:{session}}=await sb.auth.getSession();let ok=false;
  if(session){UID=session.user.id;const{data}=await sb.from('super_admins').select('id').eq('user_id',UID).maybeSingle();ok=!!data;if(!ok){await sb.auth.signOut();$('#err').textContent='Akun ini bukan Super Admin.'}}
  authed=ok;$('#login').hidden=ok;$('#app').hidden=!ok;if(ok){await load(UID);render()}else $('#uid').focus()}
$('#lf').addEventListener('submit',async e=>{e.preventDefault();$('#err').textContent='';
  const{error}=await sb.auth.signInWithPassword({email:$('#uid').value.trim(),password:$('#pwd').value});
  if(error){$('#err').textContent=error.message=='Invalid login credentials'?'Email atau password salah.':'Gagal login: '+error.message;return}$('#pwd').value='';gate()});
async function logout(){await sb.auth.signOut();authed=false;history.replaceState(null,'',location.pathname);gate()}
gate();
