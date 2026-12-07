import {useState} from 'react';
import {Modal} from './ui';

export default function ChangePassword({onClose}:{onClose:()=>void}){
  const [error,setError]=useState('');const [done,setDone]=useState(false);const [busy,setBusy]=useState(false);
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();const f=new FormData(e.currentTarget);setError('');
    const next=String(f.get('new_password'));
    if(next!==String(f.get('confirm'))){setError('The new passwords do not match');return}
    setBusy(true);
    try{
      const r=await fetch('/api/v1/me/password',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+sessionStorage.getItem('token')},body:JSON.stringify({current_password:f.get('current_password'),new_password:next})});
      const data=await r.json().catch(()=>({}));
      if(!r.ok)setError(typeof data.detail==='string'?data.detail:'Could not change the password');else setDone(true);
    }catch{setError('Could not reach the server')}
    finally{setBusy(false)}
  }
  return <Modal title="Change password" onClose={onClose}>
    {done?<div className="modal-form"><p>Your password has been changed. Use it the next time you sign in.</p><div className="modal-actions"><button className="btn primary" onClick={onClose}>Done</button></div></div>
    :<form className="modal-form" onSubmit={submit}>
      <label className="field">Current password<input name="current_password" type="password" required autoFocus autoComplete="current-password"/></label>
      <label className="field">New password (at least 10 characters)<input name="new_password" type="password" required minLength={10} maxLength={200} autoComplete="new-password"/></label>
      <label className="field">Confirm new password<input name="confirm" type="password" required minLength={10} autoComplete="new-password"/></label>
      {error&&<p role="alert" style={{color:'#de350b'}}>{error}</p>}
      <div className="modal-actions"><button type="button" className="btn subtle" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy?'Saving…':'Change password'}</button></div>
    </form>}
  </Modal>;
}
