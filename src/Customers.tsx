import {useEffect,useState} from 'react';

type Customer={name:string;website:string};

export default function Customers(){
  const [list,setList]=useState<Customer[]|null>(null);const [failed,setFailed]=useState(false);
  useEffect(()=>{fetch('/api/v1/public/customers').then(r=>{if(!r.ok)throw Error();return r.json()}).then(setList).catch(()=>setFailed(true))},[]);
  return <div className="splash" style={{alignItems:'flex-start',padding:'48px 24px'}}>
    <div style={{maxWidth:880,margin:'0 auto',width:'100%'}}>
      <div className="logo big">iverto<span>.ai</span></div>
      <h1 style={{margin:'24px 0 8px'}}>Companies using Iverto</h1>
      <p className="muted" style={{marginBottom:24}}>Teams that trust Iverto to run their work.</p>
      {failed&&<p className="muted">Unable to load customers right now.</p>}
      {list&&!list.length&&<p className="muted">No companies to show yet.</p>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(220px,1fr))',gap:16}}>
        {list?.map(c=>{const inner=<><div className="org-ico" style={{width:44,height:44,fontSize:18,fontWeight:600,marginBottom:10}}>{c.name.charAt(0).toUpperCase()}</div><b>{c.name}</b></>;
          return c.website?<a key={c.name} className="card" href={c.website} target="_blank" rel="noopener noreferrer" style={{textDecoration:'none',color:'inherit'}}>{inner}</a>:<div key={c.name} className="card">{inner}</div>})}
      </div>
      <p style={{marginTop:32}}><a href="/">Sign in</a></p>
    </div>
  </div>;
}
