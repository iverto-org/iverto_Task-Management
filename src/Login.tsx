import {useEffect,useState} from 'react';
import {Eye,EyeOff,RefreshCw,Columns3,ShieldCheck,CalendarDays} from 'lucide-react';

export default function Login(){
  const [error,setError]=useState('');const [show,setShow]=useState(false);
  const [challenge,setChallenge]=useState<{captcha_id:string;question:string}|null>(null);
  const [answer,setAnswer]=useState('');const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(false);
  async function refresh(){
    setLoading(true);setChallenge(null);setAnswer('');
    try{const r=await fetch('/api/v1/captcha',{cache:'no-store'});if(!r.ok)throw Error();setChallenge(await r.json())}
    catch{setError('Unable to load verification. Check the backend and retry.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{void refresh()},[]);
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(!challenge||busy)return;
    const f=new FormData(e.currentTarget);setBusy(true);setError('');
    try{
      const r=await fetch('/api/v1/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:f.get('email'),password:f.get('password'),captcha_id:challenge.captcha_id,captcha_answer:Number(answer)})});
      const data=await r.json();
      if(!r.ok)throw Error(typeof data.detail==='string'?data.detail:'Login failed');
      sessionStorage.setItem('token',data.access_token);location.reload();
    }catch(err){setError(err instanceof Error?err.message:'Login failed');await refresh()}
    finally{setBusy(false)}
  }
  return <div className="login-page">
    <div className="login-hero">
      <div className="logo big">iverto<span>.ai</span></div>
      <h1>Plan, track and ship work together.</h1>
      <p>One workspace for tasks, approvals and delivery timelines.</p>
      <ul>
        <li><Columns3 size={20}/><div><b>Kanban boards</b><span>Drag tasks across your workflow in real time.</span></div></li>
        <li><ShieldCheck size={20}/><div><b>Role-based workflow</b><span>Proposals, approvals and reviews for every role.</span></div></li>
        <li><CalendarDays size={20}/><div><b>Project timelines</b><span>See deadlines and monthly progress at a glance.</span></div></li>
      </ul>
    </div>
    <div className="login-panel">
      <form className="login-card" onSubmit={submit}>
        <h2>Welcome back</h2><p className="muted">Sign in to your workspace</p>
        <label className="field">Email<input name="email" type="email" autoComplete="username" placeholder="you@company.com" required/></label>
        <label className="field" htmlFor="login-password">Password</label>
        <div className="password-wrap">
          <input id="login-password" name="password" type={show?'text':'password'} autoComplete="current-password" required/>
          <button type="button" className="icon-btn password-toggle" aria-label={show?'Hide password':'Show password'} aria-pressed={show} onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button>
        </div>
        <label className="field" htmlFor="captcha-answer">Security verification</label>
        <div className="captcha-box">
          <strong aria-live="polite">{challenge?.question||(loading?'Loading…':'Unavailable')}</strong>
          <button type="button" className="icon-btn" aria-label="Refresh CAPTCHA" disabled={busy||loading} onClick={()=>{setError('');void refresh()}}><RefreshCw size={16}/></button>
        </div>
        <input id="captcha-answer" type="text" inputMode="numeric" pattern="[0-9]+" placeholder="Enter the answer" value={answer} onChange={e=>setAnswer(e.target.value)} required autoComplete="off"/>
        <small className="muted">Solve the calculation to verify your login.</small>
        {error&&<p className="form-error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={busy||loading||!challenge}>{busy?'Signing in…':'Sign in'}</button>
      </form>
      <p className="muted" style={{textAlign:'center',marginTop:12}}><a href="/customers">Companies using Iverto</a></p>
    </div>
  </div>;
}
