import {useState} from 'react';
import {KeyRound,LogOut} from 'lucide-react';
import ChangePassword from './ChangePassword';
import {api,label} from './api';
import ProjectTimeline from './ProjectTimeline';
import {Empty} from './ui';

export function logout(){sessionStorage.clear();window.location.assign('/')}

export default function CompanyPortal(){
  if(window.location.pathname==='/timeline')return <PortalShell><button className="btn subtle" onClick={()=>window.location.assign('/')}>← Back to company portal</button><ProjectTimeline role="Company"/></PortalShell>;
  return <PortalHome/>;
}
function PortalShell({children}:{children:React.ReactNode}){
  const [pwd,setPwd]=useState(false);
  return <div className="portal"><header className="topbar"><div className="logo">iverto<span>.ai</span><em>Company Portal</em></div><div className="grow"/><button className="btn subtle" onClick={()=>window.location.assign('/timeline')}>Project timeline</button><button className="btn subtle" onClick={()=>setPwd(true)}><KeyRound size={16}/>Change password</button><button className="btn subtle" onClick={logout}><LogOut size={16}/>Log out</button></header><div className="portal-body">{children}</div>{pwd&&<ChangePassword onClose={()=>setPwd(false)}/>}</div>;
}
function PortalHome(){
  const q=api.useCompanyPortalQuery(undefined,{pollingInterval:4000});const data=q.data;
  const tasks=data?.products.flatMap(p=>p.tasks)||[];const done=tasks.filter(t=>t.status==='DONE').length;
  const pct=(n:number,d:number)=>d?Math.round(n*100/d):0;
  return <PortalShell>
    {q.isError?<div className="card"><p>Unable to access company portal.</p><button className="btn primary" onClick={()=>q.refetch()}>Retry</button></div>
    :!data?<p className="muted">Loading company details…</p>:<>
      <div><h2>{data.organisation.name}</h2><p className="muted">Product development and task completion</p></div>
      <div className="stats">{[['Products',data.products.length],['Total tasks',tasks.length],['Completed',done],['Pending',tasks.length-done],['Completion',pct(done,tasks.length)+'%']].map(([n,v])=><div className="stat static" key={n}><span className="stat-bar" style={{background:'var(--brand)'}}/><small>{n}</small><strong>{v}</strong></div>)}</div>
      <div className="card"><h3>Overall progress</h3><div className="track big"><div style={{width:pct(done,tasks.length)+'%',background:'var(--brand)'}}/></div></div>
      {data.products.map(p=>{const d=p.tasks.filter(t=>t.status==='DONE').length;return <section className="card" key={p.id}>
        <div className="row"><h3>{p.name} <span className="chip">{p.prefix}</span></h3><span className="muted">{d} / {p.tasks.length} completed</span></div>
        <div className="track"><div style={{width:pct(d,p.tasks.length)+'%',background:'var(--brand)'}}/></div>
        <div className="tablewrap"><table className="table static"><thead><tr><th>Task</th><th>Status</th><th>Deadline</th></tr></thead><tbody>{p.tasks.map(t=><tr key={t.key}><td><span className="key">{t.key}</span> {t.title}</td><td><span className={'lozenge s-'+t.status}>{label(t.status)}</span></td><td>{t.due_date||'—'}</td></tr>)}</tbody></table></div></section>})}
      {!data.products.length&&<div className="card"><Empty title="No products yet"/></div>}
    </>}
  </PortalShell>;
}
