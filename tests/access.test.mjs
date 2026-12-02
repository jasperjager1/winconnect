import test from 'node:test';
import assert from 'node:assert/strict';
import {authenticate} from '../lib/auth.mjs';
import {provider,sessionToken} from '../lib/provider.mjs';
import {endpoint} from '../lib/http.mjs';
const user={id:'user',invited_at:'2026-01-01',email_confirmed_at:'2026-01-02'};
function authDb(person=user){const calls=[];return {calls,async rpc(fn,args){calls.push([fn,args]);return true},async auth(path,data,method,jwt){calls.push([path,data,method,jwt]);return {user:person,access_token:'provider-token'}},async issue(){return 'a'.repeat(64)}}}
const credentials={email:'test@example.test',password:'private-password-123',code:'123456'};
test('Verification and recovery require a provider-verified code, invited identity and password update',async()=>{
 for(const [action,type] of [['invite','invite'],['reset','recovery']]){
 const db=authDb();const r=await authenticate(db,{...credentials,action},'test','');assert.equal(r.status,200);
 assert.ok(db.calls.some(([p,d])=>p==='verify'&&d.type===type&&d.token===credentials.code));
 assert.ok(db.calls.some(([p,d,m,j])=>p==='user'&&d.password===credentials.password&&m==='PUT'&&j==='provider-token'));
 assert.match(r.cookie,/Secure; HttpOnly; SameSite=Strict/);assert.equal(JSON.stringify(r.body).includes('token'),false);
 }
 for(const action of ['invite','reset','login'])for(const person of [{...user,invited_at:null},{...user,email_confirmed_at:null}]){
 const r=await authenticate(authDb(person),{...credentials,action},'ip','');assert.equal(r.status,400);assert.equal(r.cookie,undefined)}
 const rejected=authDb();rejected.auth=async()=>{throw Object.assign(Error('auth'),{status:400})};
 assert.equal((await authenticate(rejected,{...credentials,action:'reset'},'test','')).status,400);
 assert.equal((await authenticate(rejected,{...credentials,action:'recover'},'test','')).status,200);
 assert.equal((await authenticate(authDb(),{...credentials,action:'signup'},'test','')).status,400);
});
test('Sign out revokes the stored session, clears the cookie and throttles prevent provider calls',async()=>{
 const d=authDb();const token='b'.repeat(64);const result=await authenticate(d,{action:'logout'},'ip','__Host-winconnect='+token);
 assert.match(result.cookie,/Max-Age=0/);assert.equal(d.calls[0][0],'wc_session_end');assert.notEqual(d.calls[0][1].token_digest,token);
 d.rpc=async()=>false;assert.equal((await authenticate(d,{...credentials,action:'login'},'ip','')).status,429);
});
test('HTTP admission rejects missing cookies, impersonation headers, foreign origins and unsupported methods',async()=>{
 const request=async(method,headers)=>{let status;const res={setHeader(){},status(n){status=n;return this},json(){return status}};
 return endpoint('exchange',()=>({identity:async()=>null}),{})({url:'/api/exchange',method,headers:{host:'win.test',...headers},body:{type:'join'}},res)};
 assert.equal(await request('GET',{'oai-authenticated-user-id':'admin',authorization:'Bearer fake'}),401);
 assert.equal(await request('GET',{cookie:'__Host-winconnect='+'a'.repeat(64)}),401);
 assert.equal(await request('POST',{origin:'https://other.test','content-type':'application/json'}),403);
 assert.equal(await request('DELETE',{}),405);
});
test('Postgres adapter checks revision and returns conflicts without overwriting newer records',async()=>{
 const calls=[];const db=provider({SUPABASE_URL:'https://db.example',SUPABASE_SECRET_KEY:'secret',SUPABASE_PUBLISHABLE_KEY:'public'},async(url,opts)=>{calls.push([url,opts]);return Response.json([])});
 assert.equal(await db.save(12,{users:{}}),false);const [url,opts]=calls[0];assert.equal(url.searchParams.get('revision'),'eq.12');assert.equal(opts.method,'PATCH');assert.equal(JSON.parse(opts.body).revision,13);
 assert.equal(await db.identity('forged-cookie=value'),null);assert.equal(sessionToken('__Host-winconnect=a'),null);
});
test('Default invitation and recovery links verify the provider identity and recipient before setting a password',async()=>{
 for(const action of ['invite','reset']){
  const db=authDb();db.auth=async(path,data,method)=>method==='GET'?{...user,email:credentials.email}:{};
  assert.equal((await authenticate(db,{...credentials,action,linkToken:'test-link'},'ip','')).status,200);
  assert.equal((await authenticate(db,{...credentials,email:'different@example.test',action,linkToken:'test-link'},'ip','')).status,400);
 }
});

test('Public joining sends a setup email without administrator approval and respects rate limits',async()=>{
 const {access}=await import('../lib/access.mjs');
 const sent=[];
 const db={rpc:async()=>true,invite:async email=>sent.push(email)};
 const body={action:'join',email:'  New@Example.test  '};
 assert.equal((await access(db,body,'ip',null,{})).status,200);
 assert.deepEqual(sent,['new@example.test']);
 db.rpc=async()=>false;
 assert.equal((await access(db,body,'ip',null,{})).status,429);
 assert.equal(sent.length,1);
});
