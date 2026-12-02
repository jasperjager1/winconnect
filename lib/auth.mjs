import {cookieName,digest,sessionToken} from './provider.mjs';
const result=(status,body,cookie)=>({status,body,cookie});
const sessionCookie=(value,ttl)=>cookieName+'='+value+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+ttl;
const denied=()=>result(400,{error:'Sign-in or verification failed. Check your details or request a new code.'});
export async function authenticate(db,body,ip,cookie){
 const {action}=body;
 if(action==='logout'){
  const token=sessionToken(cookie);
  if(token)await db.rpc('wc_session_end',{token_digest:digest(token)});
  return result(200,{ok:true},sessionCookie('',0));
 }
 if(!['login','invite','recover','reset'].includes(action))return denied();
 const email=typeof body.email==='string'?body.email.trim().toLowerCase():'',password=body.password;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return denied();
 for(const [scope,max] of [['ip:'+ip,60],['email:'+email,12]]){
  if(!await db.rpc('wc_throttle',{key_hash:digest(scope+':'+action),maximum:max}))return result(429,{error:'Please try again in 15 minutes.'});
 }
 try{
  if(action==='recover'){
   try{await db.auth('recover',{email})}catch(e){if(e.status>=500||!e.status)throw e}
   return result(200,{ok:true,message:'If this account is eligible, instructions will arrive by email.'});
  }
  if(typeof password!=='string'||password.length>256||!password.length)return denied();
  let session;
  if(action==='login')session=await db.auth('token?grant_type=password',{email,password});
  else{
   if(password.length<8)return denied();
   if(body.linkToken){
    if(typeof body.linkToken!=='string'||body.linkToken.length>8192)return denied();
    const user=await db.auth('user',undefined,'GET',body.linkToken);
    if(user.email?.toLowerCase()!==email)return denied();
    session={user,access_token:body.linkToken};
   }else{
    if(!/^\d{6,10}$/.test(body.code||''))return denied();
   session=await db.auth('verify',{email,token:body.code,type:action==='invite'?'invite':'recovery'});
   }
   if(!session.user?.invited_at||!session.user?.email_confirmed_at)return denied();
   await db.auth('user',{password},'PUT',session.access_token);
  }
  if(!session.user?.invited_at||!session.user?.email_confirmed_at)return denied();
  const token=await db.issue(session.user);
  if(!token)return denied();
  return result(200,{ok:true},sessionCookie(token,14400));
 }catch(e){if(e.message==='auth'&&e.status>=400&&e.status<500)return denied();throw e}
}
