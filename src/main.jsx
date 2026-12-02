import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import Marketplace from './marketplace';
const modes={access:'Create account',login:'Sign in',invite:'Accept invitation',recover:'Request password reset',reset:'Set a new password'};
const fragment=new URLSearchParams(location.hash.slice(1));
const linkType=fragment.get('type'),linkToken=fragment.get('access_token');
const linkedMode=linkToken&&(linkType==='invite'?'invite':linkType==='recovery'?'reset':null);
if(fragment.has('access_token')||fragment.has('refresh_token'))history.replaceState(null,'','/account');
function Account(){
 const initial=linkedMode||new URLSearchParams(location.search).get('mode');
 const [mode,setMode]=useState(Object.hasOwn(modes,initial)?initial:'login'),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[email,setEmail]=useState(''),[failure,setFailure]=useState(false),[showPassword,setShowPassword]=useState(false);
 function select(m){setMode(m);setNotice('');setFailure(false);setShowPassword(false)}
 async function submit(e){
  e.preventDefault();if(busy)return;setBusy(true);setNotice('');setFailure(false);
  const data=Object.fromEntries(new FormData(e.currentTarget));
  try{
   const r=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,action:mode==='access'?'join':mode,...(linkedMode===mode?{linkToken}:{})})});
   const result=await r.json();
   if(!r.ok)throw Error(result.error);
   if(['access','recover'].includes(mode)){setNotice(result.message)}else location.replace('/');
  }catch(err){setFailure(true);setNotice(err instanceof TypeError?'Could not reach WinConnect. Check your connection and try again.':err.message)}finally{setBusy(false)}
 }
 return <main className="authpage"><section className="authpanel"><a className="authbrand" href="/"><img src="/winconnect-light.svg" alt=""/>WinConnect</a><div className="eyebrow">WINCHESTER INTERNSHIPS</div><h1>{modes[mode]}</h1><p>{mode===linkedMode?'Enter the email address that received this link and choose your password.':mode==='login'?'Sign in with the email you used to join.':mode==='invite'?'Start with the link in your invitation email. If your email contains a verification code, enter it below.':mode==='access'?'Join as a student, parent or internship host. Enter your email and we’ll send you a link to choose a password.':mode==='recover'?'Enter the email address on your WinConnect account.':'Open the link in your reset email. If you received a verification code, enter it below.'}</p><form key={mode} onSubmit={submit}><label className="field">Email address<input type="email" required name="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)}/></label>{mode!==linkedMode&&['invite','reset'].includes(mode)&&<label className="field">Email verification code<input name="code" required inputMode="numeric" pattern="[0-9]{6,10}" autoComplete="one-time-code"/></label>}{!['recover','access'].includes(mode)&&<label className="field">{mode==='login'?'Password':'New password (8 or more characters)'}<input name="password" type={showPassword?"text":"password"} required minLength={mode==='login'?1:8} maxLength={256} autoComplete={mode==='login'?'current-password':'new-password'}/></label>}{!['recover','access'].includes(mode)&&<button type="button" className="password-toggle" aria-pressed={showPassword} onClick={()=>setShowPassword(!showPassword)}>{showPassword?"Hide password":"Show password"}</button>}<button className="primary" disabled={busy}>{busy?'Please wait…':modes[mode]}</button></form>{notice&&<p className={failure?"alert":"notice"} role={failure?"alert":"status"}>{notice}</p>}<div className="authlinks">{(mode==='login'?['access','recover']:mode==='recover'?['login','reset']:['login',...(mode==='access'?['invite']:[])]).filter(m=>m!==mode).map(m=><button key={m} disabled={busy} onClick={()=>select(m)}>{modes[m]}</button>)}</div><small>Local connections. Limitless opportunities.</small></section></main>
}
const theme=localStorage.getItem('win-theme');document.documentElement.dataset.theme=theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
function Home(){
 return <main className="authpage"><section className="authpanel public-home">
 <a className="authbrand" href="/"><img src="/winconnect-light.svg" alt=""/>WinConnect</a>
 <h1>Your future starts with your community.</h1>
 <p>Discover internships, explore careers, and build meaningful professional connections through Winchester's community of students, parents and professionals.</p>
 <div className="authlinks"><a className="primary" href="/account?mode=access">Create account</a><a href="/account">Sign in</a></div>
 <div className="join-steps">
 <h2>How to get started</h2>
 <ol><li><strong>Create an account.</strong> Enter your email to receive a setup link.</li><li><strong>Confirm your email.</strong> Open the email link and choose a password.</li><li><strong>Build your profile.</strong> Explore internships as a student or post opportunities as a parent or host.</li></ol>
 </div><small>Local connections. Limitless opportunities.</small>
 </section></main>
}
const root=createRoot(document.getElementById('root'));
if(linkedMode||location.pathname.replace(/\/$/,'')==='/account')root.render(<Account/>);
else {
 root.render(<Home/>);
 fetch('/api/exchange',{cache:'no-store'}).then(async response=>{if(response.ok)root.render(<Marketplace initialState={await response.json()}/>)}).catch(()=>{});
}

