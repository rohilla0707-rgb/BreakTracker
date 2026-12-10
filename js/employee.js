import {sb,$,esc,dur,tm,dt,since,guard,signOut} from './common.js';
const me=await guard('employee');
if(me){
  $('#who').textContent=me.full_name||me.username;
  let shift,types=[];
  const typeName=()=>types.find(t=>t.id===shift.break_type_id)?.name||'Break';
  async function load(){
    const {data,error}=await sb.rpc('start_shift'); // idempotent: restores open shift after refresh
    if(error)return alert(error.message);
    shift=data;
    ({data:types}=await sb.from('break_types').select('*').eq('is_active',true).order('name'));
    render(); history();
  }
  function render(){
    const act=shift.status==='active';
    $('#st').innerHTML=`<span class="dot ${act?'active':'break'}"></span>${act?'Active':esc(typeName())}`;
    $('#li').textContent=dt(shift.login_at);
    $('#btns').innerHTML=`<button class="btn ${act?'primary':''}" data-id="">🟢 Active</button>`+
      types.map(t=>`<button class="btn ${shift.break_type_id===t.id?'warn':''}" data-id="${t.id}">${esc(t.name)}</button>`).join('');
    tick();
  }
  async function history(){
    const {data}=await sb.from('breaks').select('*').eq('shift_id',shift.id).order('start_at',{ascending:false});
    $('#hist').innerHTML=(data||[]).map(b=>`<tr><td>${esc(b.break_name)}</td><td>${tm(b.start_at)}</td><td>${b.end_at?tm(b.end_at):'<i>ongoing</i>'}</td><td class="mono">${dur(b.duration_seconds??since(b.start_at))}</td></tr>`).join('')||'<tr><td colspan=4 class="muted">No breaks yet</td></tr>';
  }
  function tick(){ if(!shift)return; $('#tm').textContent=dur(since(shift.status_since)); $('#sh').textContent=dur(since(shift.login_at)); }
  setInterval(tick,1000);
  $('#btns').onclick=async e=>{
    const b=e.target.closest('button'); if(!b)return;
    const id=b.dataset.id===''?null:+b.dataset.id;
    document.querySelectorAll('#btns button').forEach(x=>x.disabled=true);
    const {data,error}=await sb.rpc('set_status',{p_break:id});
    if(error)alert(error.message); else shift=data;
    render(); history();
  };
  $('#out').onclick=async()=>{
    if(!confirm('End your shift and log out?'))return;
    const {error}=await sb.rpc('end_shift'); if(error)return alert(error.message);
    signOut();
  };
  // sync across tabs / admin deactivation
  sb.channel('me').on('postgres_changes',{event:'*',schema:'public',table:'shifts',filter:`user_id=eq.${me.id}`},p=>{
    if(p.new?.logout_at)return signOut();
    if(p.new?.id){shift=p.new;render();history();}
  }).subscribe();
  load();
}
