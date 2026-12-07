import {useEffect,useState} from 'react';
import {Building2,Trash2} from 'lucide-react';
import {Org,Send,api} from './api';
import {CSV_TEMPLATE,csvToEmployees} from './csv';
import {Avatar,ProjectIcon} from './ui';

const PLAN_NAMES={owner:'Owner (free)',paid:'Paid',unpaid:'Unpaid'};

function ImportUsers({orgId,send:_send}:{orgId:number;send:Send}){
  const [busy,setBusy]=useState(false);const [result,setResult]=useState<{created:number;errors:{line:number;email:string;message:string}[]}|null>(null);const [problem,setProblem]=useState('');
  const [mutate]=api.useMutateMutation();
  async function onFile(e:React.ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    setResult(null);setProblem('');
    if(!/\.csv$/i.test(file.name)){setProblem('Please choose a .csv file. In Excel or Google Sheets use File → Save as / Download → CSV.');return}
    const {rows,missing}=csvToEmployees(await file.text());
    if(missing.length){setProblem(`The file must have these columns: ${missing.join(', ')}. Expected header: employee_id, name, email, password, role, team.`);return}
    if(!rows.length){setProblem('The file has no employee rows.');return}
    setBusy(true);
    try{setResult(await mutate({path:`/organisations/${orgId}/users/import`,method:'POST',body:{rows}}).unwrap() as {created:number;errors:{line:number;email:string;message:string}[]})}
    catch(err){const v=err as {data?:{detail?:string}};setProblem(typeof v.data?.detail==='string'?v.data.detail:'Import failed')}
    finally{setBusy(false)}
  }
  function template(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([CSV_TEMPLATE],{type:'text/csv'}));a.download='employees-template.csv';a.click();URL.revokeObjectURL(a.href)}
  return <div className="card"><h3>Import employees from a CSV file</h3>
    <p className="muted">Upload a spreadsheet saved as .csv with the columns <b>employee_id, name, email, password, role, team</b>. Every row becomes an account with that email and password. Only email and password are required; role defaults to Developer. Teams in the file are created automatically if the company doesn't have them yet.</p>
    <div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap',margin:'10px 0'}}>
      <label className="btn primary" style={{cursor:busy?'wait':'pointer'}}>{busy?'Importing…':'Choose CSV file'}<input type="file" accept=".csv,text/csv" hidden disabled={busy} onChange={onFile}/></label>
      <button type="button" className="btn subtle" onClick={template}>Download template</button></div>
    {problem&&<p style={{color:'#de350b'}}>{problem}</p>}
    {result&&<div><p><b>{result.created}</b> account{result.created===1?'':'s'} created{result.errors.length?`, ${result.errors.length} skipped:`:'.'}</p>
      {result.errors.length>0&&<ul style={{paddingLeft:18}}>{result.errors.map(x=><li key={x.line+x.email}>Line {x.line}{x.email?` (${x.email})`:''}: {x.message}</li>)}</ul>}</div>}
  </div>;
}

export default function OrgPanel({orgs,superAdmin,send,select}:{orgs:Org[];superAdmin:boolean;send:Send;select:(id:number)=>void}){
  const me=api.useMeQuery().data;
  const [id,setId]=useState(0);const o=orgs.find(x=>x.id===id);
  const teams=api.useTeamsQuery(id,{skip:!o||!o.active});
  const members=api.useUsersQuery(String(id),{skip:!o});
  const projects=api.useProjectsQuery(String(id),{skip:!o||superAdmin});
  // A company admin only has one organisation: open it straight away.
  useEffect(()=>{if(!superAdmin&&!id&&orgs.length===1){setId(orgs[0].id);select(orgs[0].id)}},[superAdmin,id,orgs,select]);
  function form(path:string,ok:string,convert:(f:Record<string,FormDataEntryValue>)=>unknown=f=>f){
    return async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();const el=e.currentTarget;if(await send(path,'POST',convert(Object.fromEntries(new FormData(el))),ok))el.reset()};
  }
  return <div className="org-layout">
    <div className="org-side">
      {superAdmin&&<form className="card" onSubmit={form('/organisations','Organisation created')}><h3>Create organisation</h3>
        <label className="field">Name<input name="name" required maxLength={150} placeholder="Acme Inc."/></label>
        <label className="field">Plan<select name="plan" defaultValue="unpaid"><option value="unpaid">Unpaid (must pay to use)</option><option value="paid">Paid customer</option><option value="owner">Owner company (free)</option></select></label><button className="btn primary">Add organisation</button></form>}
      <div className="card"><h3>Organisations</h3>
        {orgs.map(x=><button key={x.id} className={'org-item'+(x.id===id?' on':'')} onClick={()=>{setId(x.id);select(x.id)}}>
          <span className="org-ico"><Building2 size={18}/></span><span className="grow"><b>{x.name}</b><small>{x.users} users · {x.projects} projects · {x.tasks} tasks</small></span>
          <span className={'lozenge '+(x.plan==='unpaid'?'s-TO_DO':'s-REVIEW')}>{PLAN_NAMES[x.plan]}</span><span className={'lozenge '+(x.active?'s-DONE':'s-TO_DO')}>{x.active?'Active':'Inactive'}</span></button>)}
        {!orgs.length&&<p className="muted">No organisations.</p>}</div>
    </div>
    <div className="org-main">
      {!o?<div className="card"><div className="empty"><b>Select an organisation</b><p>Choose one on the left to manage its teams, users and projects.</p></div></div>:<>
        <div className="card"><h3>{o.name}</h3>
          {superAdmin&&<form key={o.id} className="inline-grid" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(confirm('Save organisation settings?'))await send(`/organisations/${id}`,'PATCH',{name:f.get('name'),active:f.get('active')==='1',plan:f.get('plan'),show_public:f.get('show_public')==='1',website:f.get('website')},'Settings saved')}}>
            <label className="field">Name<input name="name" defaultValue={o.name} required/></label>
            <label className="field">Status<select name="active" defaultValue={String(o.active)}><option value="1">Active</option><option value="0">Inactive</option></select></label>
            <label className="field">Plan<select name="plan" defaultValue={o.plan}><option value="owner">Owner company (free, unlimited)</option><option value="paid">Paid customer</option><option value="unpaid">Unpaid (blocked)</option></select></label>
            <label className="field">Show on public customers page<select name="show_public" defaultValue={String(o.show_public)}><option value="0">No</option><option value="1">Yes</option></select></label>
            <label className="field">Website (optional)<input name="website" type="url" defaultValue={o.website} placeholder="https://company.com"/></label>
            <button className="btn primary">Save settings</button></form>}
          <p className="muted">{o.plan==='owner'?'Owner company: free, unlimited users and projects.':o.plan==='paid'?'Paid customer: subscription active.':'Unpaid: users cannot sign in until this company is marked as Paid.'}</p>
        </div>
        {!!o.active&&<>
          {!superAdmin&&<div className="org-cols">
            <form className="card" onSubmit={form(`/organisations/${id}/teams`,'Team added')}><h3>Teams</h3>
              <div className="pill-list">{teams.currentData?.map(t=><span className="chip big" key={t.id}>{t.name}</span>)}{!teams.currentData?.length&&<span className="muted">No teams yet. Add a team first, then create projects for it.</span>}</div>
              <label className="field">Team name<input name="name" required/></label><button className="btn primary">Add team</button></form>
            <form className="card" onSubmit={form(`/organisations/${id}/projects`,'Project added',f=>({...f,team:Number(f.team),prefix:String(f.prefix).toUpperCase()}))}><h3>Add project</h3>
              <label className="field">Name<input name="name" required/></label>
              <label className="field">Unique prefix<input name="prefix" required pattern="[A-Za-z0-9]{2,12}" placeholder="e.g. WEB"/></label>
              <label className="field">Team<select name="team" required><option value="">Choose team</option>{teams.currentData?.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              <button className="btn primary">Add project</button></form>
          </div>}
          <ImportUsers orgId={id} send={send}/>
          <form className="card" onSubmit={form(`/organisations/${id}/users`,'User added',f=>({...f,team:Number(f.team)}))}><h3>Add user</h3>
            <div className="two"><label className="field">Name<input name="name" required/></label><label className="field">Email<input name="email" type="email" required/></label></div>
            <div className="two"><label className="field">Initial password<input name="password" type="password" minLength={10} required/></label>
            <label className="field">Role<select name="role">{(superAdmin?['Admin','Team Lead','Developer','HR','Company']:['Team Lead','Developer','HR','Company']).map(r=><option key={r}>{r}</option>)}</select></label></div>
            <label className="field">Team<select name="team"><option value="0">No team (Admin / HR / Company)</option>{teams.currentData?.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
            <button className="btn primary">Add user</button></form>
          <div className="org-cols">
            <div className="card"><h3>Members</h3>{members.currentData?.map(m=><div className="member" key={m.id}><Avatar name={m.name} size={28}/><span className="grow">{m.name}<small className="muted" style={{display:'block'}}>{m.employee_id?m.employee_id+' · ':''}{m.email}</small></span><span className="chip">{m.role}</span>{m.id!==me?.id&&m.role!=='Super Admin'&&(superAdmin||m.role!=='Admin')&&<button className="btn subtle" aria-label={`Delete ${m.name}`} onClick={()=>{if(confirm(`Delete ${m.name} (${m.email})? This cannot be undone.`))void send(`/organisations/${id}/users/${m.id}`,'DELETE',undefined,'User deleted')}}><Trash2 size={14}/> Delete</button>}</div>)}</div>
            {!superAdmin&&<div className="card"><h3>Projects</h3>{projects.currentData?.map(p=><div className="member" key={p.id}><ProjectIcon name={p.name} size={24}/><span className="grow">{p.name}</span><button className="btn subtle" aria-label={`Delete project ${p.name}`} onClick={()=>{if(confirm(`Delete project "${p.name}" and all its tasks, comments and history? This cannot be undone.`))void send(`/organisations/${id}/projects/${p.id}`,'DELETE',undefined,'Project deleted')}}><Trash2 size={14}/> Delete</button></div>)}{!projects.currentData?.length&&<p className="muted">No projects yet.</p>}</div>}
          </div></>}
      </>}
    </div>
  </div>;
}
