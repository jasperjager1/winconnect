import {initial} from './exchange.mjs';
import {digest} from './provider.mjs';

export async function access(db, body, ip, identity, env) {
 const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
 if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))return {status:400,body:{error:'Enter a valid email address.'}};
 if(body.action==='request-access'){
  if(!await db.rpc('wc_throttle',{key_hash:digest('access:'+ip),maximum:10}))return {status:429,body:{error:'Please try again in 15 minutes.'}};
  for(let retry=0;retry<5;retry++){
   const row=await db.read();
   const state=row?.data??initial();
   state.accessRequests??=[];
   if(state.accessRequests.some(request=>request.email===email))break;
   if(state.accessRequests.length>=1000)return {status:503,body:{error:'The request queue is full. Please check back later.'}};
   state.accessRequests.push({email,requestedAt:new Date().toISOString()});
   if(await db.save(row?.revision??0,state))return {status:200,body:{ok:true,message:'Your request was received. Check your email for an invitation after review.'}};
   if(retry===4)return {status:409,body:{error:'Please submit your request again.'}};
  }
  return {status:200,body:{ok:true,message:'Your request was received. Check your email for an invitation after review.'}};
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
