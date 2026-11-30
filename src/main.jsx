import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import Marketplace from './marketplace';
const modes={login:'Sign in',invite:'Accept invitation',recover:'Request password reset',reset:'Set a new password'};
const fragment=new URLSearchParams(location.hash.slice(1));
const linkType=fragment.get('type'),linkToken=fragment.get('access_token');
const linkedMode=linkToken&&(linkType==='invite'?'invite':linkType==='recovery'?'reset':null);
if(fragment.has('access_token')||fragment.has('refresh_token'))history.replaceState(null,'','/account');
function Account(){
 const initial=linkedMode||new URLSearchParams(location.search).get('mode');
 const [mode,setMode]=useState(Object.hasOwn(modes,initial)?initial:'login'),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 function select(m){setMode(m);setNotice('')}
 async function submit(e){
  e.preventDefault();if(busy)return;setBusy(true);setNotice('');
  const data=Object.fromEntries(new FormData(e.currentTarget));
  try{
   const r=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,action:mode,...(linkedMode===mode?{linkToken}:{})})});
   const result=await r.json();
   if(!r.ok)throw Error(result.error);
   if(mode==='recover'){setMode('reset');setNotice(result.message)}else location.replace('/');
  }catch(err){setNotice(err.message)}finally{setBusy(false)}
 }
 return <main className="authpage"><section className="authpanel"><a className="authbrand" href="/"><img src="/winconnect-light.svg" alt=""/>WinConnect</a><div className="eyebrow">INVITATION-ONLY PILOT</div><h1>{modes[mode]}</h1><p>{mode===linkedMode?'Enter the email address that received this link and choose your password.':mode==='login'?'Sign in with your invited email address.':mode==='invite'?'Use the code in your invitation email to verify your address and create your password.':mode==='recover'?'Enter the email address on your WinConnect account.':'Enter the recovery code from your email and choose a new password.'}</p><form key={mode} onSubmit={submit}><label className="field">Email address<input type="email" required name="email" autoComplete="email"/></label>{mode!==linkedMode&&['invite','reset'].includes(mode)&&<label className="field">Email verification code<input name="code" required inputMode="numeric" pattern="[0-9]{6,10}" autoComplete="one-time-code"/></label>}{mode!=='recover'&&<label className="field">{mode==='login'?'Password':'New password (12 or more characters)'}<input name="password" type="password" required minLength={mode==='login'?1:12} maxLength={256} autoComplete={mode==='login'?'current-password':'new-password'}/></label>}<button className="primary" disabled={busy}>{busy?'Please wait…':modes[mode]}</button></form>{notice&&<p role="status">{notice}</p>}<div className="authlinks">{Object.keys(modes).filter(m=>m!==mode).map(m=><button key={m} onClick={()=>select(m)}>{modes[m]}</button>)}</div><small>Local connections. Limitless opportunities.</small></section></main>
}
const theme=localStorage.getItem('win-theme');document.documentElement.dataset.theme=theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
createRoot(document.getElementById('root')).render(location.pathname==='/account'?<Account/>:<Marketplace/>);
