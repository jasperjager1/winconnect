import {provider,sessionToken} from './provider.mjs';
import {access} from './access.mjs';
import {authenticate} from './auth.mjs';
import {serve} from './api.mjs';
export function endpoint(kind, factory=provider, env=process.env){
 return async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  const reply=(status,obj)=>res.status(status).json(obj);
  if(!['GET','POST'].includes(req.method)||(kind==='auth'&&req.method!=='POST'))return reply(405,{error:'Unsupported method.'});
  const origin='https://'+req.headers.host,write=req.method==='POST';
  if(write && (req.headers.origin!==origin||req.headers['content-type']?.split(';')[0]!=='application/json'))return reply(403,{error:'Use the WinConnect form.'});
  try{
   const body=write?(typeof req.body==='string'?JSON.parse(req.body):req.body):null;
   if(write && (!body||Array.isArray(body)||typeof body!=='object'||JSON.stringify(body).length>12000))return reply(400,{error:'Invalid form submission.'});
   if(kind==='exchange'&&!sessionToken(req.headers.cookie))return reply(401,{error:'Sign in to WinConnect.'});
   const db=factory(env);
   if(kind==='auth'){
    const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown';
    const out=['join','request-access','send-invite'].includes(body.action)
      ? await access(db,body,ip,body.action==='send-invite'?await db.identity(req.headers.cookie):null,env)
      : await authenticate(db,body,ip,req.headers.cookie);
    if(out.cookie)res.setHeader('Set-Cookie',out.cookie);
    return reply(out.status,out.body);
   }
   const identity=await db.identity(req.headers.cookie);
   const response=await serve(new Request(new URL(req.url,origin),{method:req.method,headers:{origin},body:write?JSON.stringify(body):undefined}),write,{...env,DB:db},identity);
   return reply(response.status,await response.json());
  }catch(e){return reply(e instanceof SyntaxError?400:503,{error:e instanceof SyntaxError?'Invalid form submission.':'WinConnect is temporarily unavailable. Please try again later.'})}
 }
}
