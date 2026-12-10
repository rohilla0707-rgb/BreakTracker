import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import {SUPABASE_URL,SUPABASE_ANON_KEY} from './config.js';
export const sb=createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
export const $=(s,r=document)=>r.querySelector(s);
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const dur=s=>{s=Math.max(0,Math.floor(s));return [s/3600|0,s%3600/60|0,s%60].map(n=>String(n).padStart(2,'0')).join(':')};
export const tm=d=>d?new Date(d).toLocaleTimeString():'—';
export const dt=d=>d?new Date(d).toLocaleString():'—';
export const since=d=>(Date.now()-new Date(d))/1000;
export async function guard(role){
  const {data:{session}}=await sb.auth.getSession();
  if(session){
    const {data:p}=await sb.from('profiles').select('*').eq('id',session.user.id).single();
    if(p&&p.is_active&&p.role===role) return p;
    await sb.auth.signOut();
  }
  location.href='index.html';
}
export async function signOut(){await sb.auth.signOut();location.href='index.html'}
