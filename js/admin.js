import {sb,$,esc,dur,tm,dt,since,guard,signOut} from './common.js';
const me=await guard('admin');
if(me){
$('#who').textContent=me.full_name||me.username; $('#out').onclick=signOut;
let emps=[],shifts=[],rows=[],editing=null;
document.querySelectorAll('#nav a').forEach(a=>a.onclick=()=>{
  document.querySelectorAll('#nav a').forEach(x=>x.classList.toggle('on',x===a));
  document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!==a.dataset.v);});
const call=async body=>{const {data,error}=await sb.functions.invoke('admin-users',{body});
  if(error||data?.error){alert(data?.error||error.message);return false}return true};

// ---- Live monitor
async function loadLive(){
  [{data:emps},{data:shifts}]=await Promise.all([
    sb.from('profiles').select('*').eq('role','employee').order('full_name'),
    sb.from('shifts').select('*,break_types(name)').is('logout_at',null)]);
  emps=emps||[]; shifts=shifts||[];
  const by=Object.fromEntries(shifts.map(s=>[s.user_id,s]));
  const act=emps.filter(e=>e.is_active);
  let a=0,b=0,o=0;
  $('#lv').innerHTML=act.map(e=>{const s=by[e.id];
    if(!s){o++;return `<tr><td>${esc(e.full_name||e.username)}</td><td><span class="dot out"></span>Logged out</td><td>—</td><td>—</td><td>—</td></tr>`}
    const br=s.status==='break'; br?b++:a++;
    return `<tr><td>${esc(e.full_name||e.username)}</td><td><span class="dot ${br?'break':'active'}"></span>${br?'On break':'Active'}</td><td>${br?esc(s.break_types?.name||'—'):'—'}</td><td>${br?tm(s.status_since):'—'}</td><td class="mono el" data-s="${s.status_since}">${dur(since(s.status_since))}</td></tr>`}).join('')||'<tr><td colspan=5 class="muted">No employees</td></tr>';
  $('#s-t').textContent=act.length;$('#s-a').textContent=a;$('#s-b').textContent=b;$('#s-o').textContent=o;
  renderEmps(); fillEmpSelect();
}
setInterval(()=>document.querySelectorAll('.el').forEach(c=>c.textContent=dur(since(c.dataset.s))),1000);
sb.channel('live').on('postgres_changes',{event:'*',schema:'public',table:'shifts'},loadLive)
 .on('postgres_changes',{event:'*',schema:'public',table:'profiles'},loadLive).subscribe();

// ---- Employees
function renderEmps(){
  $('#el').innerHTML=emps.map(e=>`<tr><td>${esc(e.full_name)}</td><td>${esc(e.username)}</td><td>${e.is_active?'Yes':'<b>No</b>'}</td>
  <td class="acts"><button class="btn" data-e="${e.id}">Edit</button><button class="btn" data-t="${e.id}">${e.is_active?'Deactivate':'Activate'}</button><button class="btn danger" data-d="${e.id}">Delete</button></td></tr>`).join('');
}
function openForm(e){editing=e;$('#dt').textContent=e?'Edit employee':'New employee';
  $('#fn').value=e?.full_name||'';$('#fu').value=e?.username||'';$('#fu').disabled=!!e;$('#fp').value='';
  $('#fp').placeholder=e?'Leave blank to keep password':'Min 6 characters';$('#fp').required=!e;$('#fa').checked=e?e.is_active:true;$('#dlg').showModal()}
$('#addE').onclick=()=>openForm(null);
$('#sv').onclick=async()=>{
  if(!$('#ef').reportValidity())return;
  const ok=editing?await call({action:'update',id:editing.id,full_name:$('#fn').value,password:$('#fp').value,is_active:$('#fa').checked})
    :await call({action:'create',username:$('#fu').value,full_name:$('#fn').value,password:$('#fp').value});
  if(ok){$('#dlg').close();loadLive()}};
$('#el').onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  const emp=emps.find(x=>x.id===(b.dataset.e||b.dataset.t||b.dataset.d));
  if(b.dataset.e)openForm(emp);
  else if(b.dataset.t){if(await call({action:'update',id:emp.id,full_name:emp.full_name,is_active:!emp.is_active}))loadLive()}
  else if(confirm(`Permanently delete ${emp.username} and ALL their records?`)){if(await call({action:'delete',id:emp.id}))loadLive()}};

// ---- Break types
async function loadTypes(){const {data}=await sb.from('break_types').select('*').order('name');
  $('#tl').innerHTML=(data||[]).map(t=>`<tr><td>${esc(t.name)}</td><td class="acts"><button class="btn" data-r="${t.id}" data-n="${esc(t.name)}">Rename</button><button class="btn danger" data-x="${t.id}">Remove</button></td></tr>`).join('')}
$('#tf').onsubmit=async e=>{e.preventDefault();const {error}=await sb.from('break_types').insert({name:$('#tn').value.trim()});
  if(error)alert(error.message);else{$('#tn').value='';loadTypes()}};
$('#tl').onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.r){const n=prompt('New name',b.dataset.n);if(n?.trim()){const {error}=await sb.from('break_types').update({name:n.trim()}).eq('id',b.dataset.r);if(error)alert(error.message)}}
  else if(confirm('Remove this break type? Past records keep its name.')){const {error}=await sb.from('break_types').delete().eq('id',b.dataset.x);if(error)alert(error.message)}
  loadTypes()};
sb.channel('bt').on('postgres_changes',{event:'*',schema:'public',table:'break_types'},loadTypes).subscribe();

// ---- Reports
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
function preset(){const p=$('#rp').value,n=new Date();let f=new Date(n),t=new Date(n);
  if(p==='week'){f.setDate(n.getDate()-((n.getDay()+6)%7))}
  if(p==='month'){f=new Date(n.getFullYear(),n.getMonth(),1)}
  if(p!=='custom'){$('#rf').value=iso(f);$('#rt').value=iso(t)}
  $('#rf').disabled=$('#rt').disabled=p!=='custom'}
$('#rp').onchange=preset; preset();
function fillEmpSelect(){const v=$('#re').value;$('#re').innerHTML='<option value="">All employees</option>'+emps.map(e=>`<option value="${e.id}">${esc(e.full_name||e.username)}</option>`).join('');$('#re').value=v}
$('#run').onclick=async()=>{
  const from=new Date($('#rf').value+'T00:00:00'),to=new Date($('#rt').value+'T00:00:00');to.setDate(to.getDate()+1);
  if(isNaN(from)||isNaN(to)||to<=from)return alert('Choose a valid date range');
  let q=sb.from('shifts').select('*,profiles(full_name,username),breaks(*)').gte('login_at',from.toISOString()).lt('login_at',to.toISOString()).order('login_at');
  if($('#re').value)q=q.eq('user_id',$('#re').value);
  const {data,error}=await q; if(error)return alert(error.message);
  const names=[...new Set((data||[]).flatMap(s=>s.breaks.map(b=>b.break_name)))].sort();
  rows=(data||[]).map(s=>{const end=s.logout_at?new Date(s.logout_at):new Date(),sess=(end-new Date(s.login_at))/1000;
    const per={};let tot=0;s.breaks.forEach(b=>{const d=b.duration_seconds??since(b.start_at);per[b.break_name]=(per[b.break_name]||0)+d;tot+=d});
    return {emp:s.profiles?.full_name||s.profiles?.username,date:new Date(s.login_at).toLocaleDateString(),login:tm(s.login_at),logout:s.logout_at?tm(s.logout_at):'(open)',sess,cnt:s.breaks.length,tot,per,work:sess-tot}});
  const head=['Employee','Date','Login','Logout','Session','Break count','Total break',...names.map(n=>n+' (time)'),'Net working'];
  const line=r=>[r.emp,r.date,r.login,r.logout,dur(r.sess),r.cnt,dur(r.tot),...names.map(n=>dur(r.per[n]||0)),dur(r.work)];
  const sum=rows.reduce((a,r)=>({c:a.c+r.cnt,t:a.t+r.tot,s:a.s+r.sess}),{c:0,t:0,s:0});
  $('#rsum').textContent=`${rows.length} shifts · ${sum.c} breaks · total break ${dur(sum.t)} · total session ${dur(sum.s)}`;
  $('#rh').innerHTML='<tr>'+head.map(h=>`<th>${esc(h)}</th>`).join('')+'</tr>';
  $('#rb').innerHTML=rows.map(r=>'<tr>'+line(r).map(c=>`<td>${esc(c)}</td>`).join('')+'</tr>').join('')||`<tr><td colspan="${head.length}" class="muted">No data</td></tr>`;
  window._csv=[head,...rows.map(line)];};
$('#csv').onclick=()=>{if(!window._csv)return alert('Run a report first');
  const t=window._csv.map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+t],{type:'text/csv'}));
  a.download=`break-report_${$('#rf').value}_${$('#rt').value}.csv`;a.click()};
loadLive(); loadTypes();
}
