import {createHash, randomBytes} from 'node:crypto';
export const digest=value=>createHash('sha256').update(value).digest('hex');
export const cookieName='__Host-winconnect';
export function sessionToken(cookie=''){
 const candidate=cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 return /^[a-f0-9]{64}$/.test(candidate||'')?candidate:null;
}
export function provider(env,send=fetch){
 if(!env.SUPABASE_URL||!env.SUPABASE_SECRET_KEY||!env.SUPABASE_PUBLISHABLE_KEY)throw Error('configuration');
 const base=new URL(env.SUPABASE_URL);
 if(base.protocol!=='https:')throw Error('configuration');
 async function call(path,{auth=false,method='POST',data,jwt,prefer}={}){
  const headers={apikey:auth?env.SUPABASE_PUBLISHABLE_KEY:env.SUPABASE_SECRET_KEY,'Content-Type':'application/json'};
  if(jwt)headers.Authorization='Bearer '+jwt;
  if(prefer)headers.Prefer=prefer;
  const r=await send(new URL(path,base),{method,headers,body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(!r.ok){const err=Error(auth?'auth':'database');err.status=r.status;err.code=(await r.json().catch(()=>({}))).error_code;throw err}
  const txt=await r.text();return txt?JSON.parse(txt):null;
 }
 const rpc=(fn,args)=>call('/rest/v1/rpc/'+fn,{data:args});
 return {
  auth:(path,data,method,jwt)=>call('/auth/v1/'+path,{auth:true,data,method,jwt}),
  rpc,
  invite:email=>call('/auth/v1/invite?redirect_to='+encodeURIComponent('https://winconnect-two.vercel.app/account'),{data:{email}}),
  async identity(cookie){const token=sessionToken(cookie);if(!token)return null;const [u]=await rpc('wc_identity',{token_digest:digest(token)});return u?{userId:u.user_id,email:u.email}:null},
  async issue(user){const token=randomBytes(32).toString('hex');if(!await rpc('wc_session_create',{token_digest:digest(token),subject:user.id}))return null;return token},
  async read(){const [row]=await call('/rest/v1/winconnect_state?id=eq.live&select=data,revision',{method:'GET'});return row},
  async save(revision,state){
   const first=revision===0;
   const path='/rest/v1/winconnect_state'+(first?'?on_conflict=id':'?id=eq.live&revision=eq.'+Number(revision));
   const rows=await call(path,{method:first?'POST':'PATCH',data:{id:'live',revision:revision+1,data:state},prefer:(first?'resolution=ignore-duplicates,':'')+'return=representation'});
   return rows.length===1;
  }
 };
}
