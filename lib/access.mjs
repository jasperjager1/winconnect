import {initial} from './exchange.mjs';
import {digest} from './provider.mjs';

export async function access(db, body, ip, identity, env) {
 const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return {status:400,body:{error:'Enter a valid email address.'}};
 if(['join','request-access'].includes(body.action)){
  for(const [scope,maximum] of [['ip:'+ip,10],['email:'+email,3]]){
   if(!await db.rpc('wc_throttle',{key_hash:digest('join:'+scope),maximum}))return {status:429,body:{error:'Too many requests. Please try again in 15 minutes.'}};
  }
  try{await db.invite(email)}catch(error){
   if(error.code!=='email_exists'&&error.code!=='user_already_exists')return {status:503,body:{error:'We could not send the setup email. Please try again later.'}};
  }
  return {status:200,body:{ok:true,message:'Check your inbox and spam folder for your setup link. Already have an account? Sign in or reset your password.'}};
 }
 const allowed=(env.ADMIN_USER_IDS||'').split(',').map(id=>id.trim());
 if(!identity||!allowed.includes(identity.userId))return {status:403,body:{error:'Administrator access is required.'}};
 const row=await db.read();
 if(row?.data.users[identity.userId]?.blocked)return {status:403,body:{error:'Administrator access is required.'}};
 if(!await db.rpc('wc_throttle',{key_hash:digest('invite:'+identity.userId),maximum:12}))return {status:429,body:{error:'Please try again in 15 minutes.'}};
 try{await db.invite(email)}catch{return {status:502,body:{error:'Supabase could not send the invitation. Check email delivery settings and whether this account already exists.'}}}
 for(let retry=0;retry<5;retry++){
  const current=await db.read();
  const request=current?.data.accessRequests?.find(item=>item.email===email);
  if(!request)break;
  request.invitedAt=new Date().toISOString();
  if(await db.save(current.revision,current.data))break;
 }
 return {status:200,body:{ok:true,message:'Invitation sent.'}};
}
