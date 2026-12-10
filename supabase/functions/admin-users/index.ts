// Edge Function: admin-only user management. Service role key stays server-side.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type' };
const json = (o:unknown,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async (req)=>{
  if (req.method==='OPTIONS') return new Response('ok',{headers:cors});
  try {
    const url=Deno.env.get('SUPABASE_URL')!;
    const caller=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')??''}}});
    const {data:{user}}=await caller.auth.getUser();
    const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    if(!user) return json({error:'Unauthorized'},401);
    const {data:me}=await admin.from('profiles').select('role,is_active').eq('id',user.id).single();
    if(me?.role!=='admin'||!me.is_active) return json({error:'Forbidden'},403);
    const b=await req.json();
    if(b.action==='create'){
      const u=String(b.username||'').trim().toLowerCase();
      if(!/^[a-z0-9._-]{3,30}$/.test(u)) return json({error:'Username: 3-30 chars (a-z, 0-9, . _ -)'},400);
      if(String(b.password||'').length<6) return json({error:'Password min 6 chars'},400);
      const {error}=await admin.auth.admin.createUser({email:`${u}@employee.local`,password:b.password,email_confirm:true,user_metadata:{username:u,full_name:b.full_name||''}});
      if(error) return json({error:error.message},400);
    } else if(b.action==='update'){
      const attrs:any={ban_duration:b.is_active?'none':'876000h'};
      if(b.password){ if(b.password.length<6) return json({error:'Password min 6 chars'},400); attrs.password=b.password; }
      const {error}=await admin.auth.admin.updateUserById(b.id,attrs);
      if(error) return json({error:error.message},400);
      await admin.from('profiles').update({full_name:b.full_name,is_active:!!b.is_active}).eq('id',b.id);
      if(!b.is_active){
        const now=new Date().toISOString();
        await admin.from('breaks').update({end_at:now}).eq('user_id',b.id).is('end_at',null);
        await admin.from('shifts').update({logout_at:now,status:'logged_out',break_type_id:null,status_since:now}).eq('user_id',b.id).is('logout_at',null);
      }
    } else if(b.action==='delete'){
      if(b.id===user.id) return json({error:'You cannot delete yourself'},400);
      const {error}=await admin.auth.admin.deleteUser(b.id);
      if(error) return json({error:error.message},400);
    } else return json({error:'Unknown action'},400);
    return json({ok:true});
  } catch(e){ return json({error:String(e)},500); }
});
