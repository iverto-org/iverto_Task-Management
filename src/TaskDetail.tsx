import {useState} from 'react';
import {ChevronDown,Pencil} from 'lucide-react';
import {Ask,Ctx,PRIORITIES,Project,Send,Task,User,api,fmtDate,label,labelsOf,timeAgo} from './api';
import {Avatar,Modal,PriorityIcon,ProjectIcon,StatusLozenge} from './ui';

export function assignable(users:User[],projects:Project[],orgId:number,projectId:number){
  const team=projects.find(p=>p.id===projectId)?.team;
  return users.filter(v=>v.organisation_id===orgId&&v.team===team&&['Developer','Team Lead'].includes(v.role));
}

export function AskDialog({ask,onClose}:{ask:Ask;onClose:()=>void}){
  const [text,setText]=useState('');
  return <Modal title={ask.title} onClose={onClose}>
    <form className="modal-form" onSubmit={e=>{e.preventDefault();ask.run(text.trim());onClose()}}>
      {ask.text&&<label className="field">{ask.label||'Reason'}<textarea autoFocus required value={text} onChange={e=>setText(e.target.value)} placeholder="Type here…"/></label>}
      <div className="modal-actions"><button type="button" className="btn subtle" onClick={onClose}>Cancel</button><button className={'btn '+(ask.danger?'danger':'primary')}>{ask.confirm}</button></div>
    </form>
  </Modal>;
}

export function CreateModal({ctx,mgr,send,onClose}:{ctx:Ctx;mgr:boolean;send:Send;onClose:()=>void}){
  const {projects,users}=ctx;const [p,setP]=useState(projects[0]?.id||0);const proj=projects.find(x=>x.id===p);
  return <Modal title={mgr?'Create task':'Propose a task'} onClose={onClose}>
    <form className="modal-form" onSubmit={async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));
      const ok=await send(`/projects/${p}/${mgr?'tasks':'task-proposals'}`,'POST',{...f,assignee_id:f.assignee_id?Number(f.assignee_id):null,due_date:f.due_date||null},mgr?'Task created':'Proposal submitted');if(ok)onClose()}}>
      <label className="field">Project<select value={p} onChange={e=>setP(+e.target.value)}>{projects.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
      <label className="field">Summary<input name="title" required maxLength={200} autoFocus placeholder="What needs to be done?"/></label>
      <label className="field">Description<textarea name="description" placeholder="Add more detail…"/></label>
      {mgr?<label className="field">Assignee<select name="assignee_id" required><option value="">Select assignee</option>{assignable(users,projects,proj?.organisation_id||0,p).map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
        :<label className="field">Reason for proposal<textarea name="reason" required placeholder="Why should this be worked on?"/></label>}
      <div className="two"><label className="field">Priority<select name="priority" defaultValue="Medium">{PRIORITIES.map(v=><option key={v}>{v}</option>)}</select></label>
        <label className="field">Due date<input name="due_date" type="date" required={mgr}/></label></div>
      <label className="field">Labels<input name="labels" placeholder="frontend, bug"/></label>
      <div className="modal-actions"><button type="button" className="btn subtle" onClick={onClose}>Cancel</button><button className="btn primary">{mgr?'Create':'Submit proposal'}</button></div>
    </form>
  </Modal>;
}

export function TaskModal({t,ctx,send,onClose,ask}:{t:Task;ctx:Ctx;send:Send;onClose:()=>void;ask:(a:Ask)=>void}){
  const entries=api.useEntriesQuery(`/tasks/${t.id}/activity`);
  const comments=api.useEntriesQuery(`/tasks/${t.id}/comments`);
  const [tab,setTab]=useState<'comments'|'history'>('comments');
  const [edit,setEdit]=useState(false);const [menu,setMenu]=useState(false);
  const {mgr,hr,users,projects}=ctx;const next=ctx.transitions(t);
  const people=assignable(users,projects,t.organisation_id,t.project_id);
  const proposed=t.status==='PROPOSED'&&!t.archived;
  return <Modal title={t.key} onClose={onClose} wide bare>
    <div className="im-head">
      <div className="crumbs"><ProjectIcon name={t.project_name} size={18}/><span>{t.project_name}</span><span className="sep">/</span><b>{t.key}</b></div>
      <button className="btn subtle" onClick={onClose}>Close</button>
    </div>
    <div className="im-body">
      <div className="im-main">
        <h2 className="im-title">{t.title}</h2>
        <div className="im-actions">
          <div className="menuwrap">
            <button className={'statusbtn s-'+(t.archived?'REJECTED':t.status)} disabled={!next.length} onClick={()=>setMenu(!menu)} aria-haspopup="menu" aria-expanded={menu}>
              {t.archived?'Rejected':label(t.status)}{next.length>0&&<ChevronDown size={14}/>}
            </button>
            {menu&&<div className="menu" role="menu">{next.map(s=><button key={s} role="menuitem" onClick={()=>{setMenu(false);ctx.move(t,s)}}>Move to <StatusLozenge status={s}/></button>)}</div>}
          </div>
          {mgr&&!t.archived&&<button className="btn subtle" onClick={()=>setEdit(!edit)}><Pencil size={14}/>{edit?'Cancel edit':'Edit'}</button>}
        </div>
        <h4>Description</h4>
        <p className="desc">{t.description||<span className="muted">No description provided.</span>}</p>
        {t.reason&&<div className="callout"><b>{t.archived?'Rejection / proposal reason':'Reason'}</b><p>{t.reason}</p></div>}

        {mgr&&proposed&&<form className="inline-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await send(`/tasks/${t.id}/approve`,'PATCH',{version:t.version,assignee_id:Number(f.get('assignee')),due_date:f.get('due')||null},'Proposal approved')}}>
          <h4>Review proposal</h4>
          <div className="two"><label className="field">Assignee<select name="assignee" required defaultValue={t.assignee_id||''}><option value="">Select</option>{people.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
          <label className="field">Due date<input type="date" name="due" defaultValue={t.due_date} required/></label></div>
          <div className="modal-actions left"><button className="btn primary">Approve proposal</button>
          <button type="button" className="btn danger-outline" onClick={()=>ask({title:'Reject proposal',label:'Rejection reason',confirm:'Reject',text:true,danger:true,run:c=>{void send(`/tasks/${t.id}/reject`,'PATCH',{version:t.version,comment:c},'Proposal rejected')}})}>Reject</button></div>
        </form>}

        {mgr&&edit&&!t.archived&&<form className="inline-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await send(`/tasks/${t.id}/edit`,'PATCH',{...Object.fromEntries(f),version:t.version},'Task updated'))setEdit(false)}}>
          <h4>Edit task</h4>
          <label className="field">Summary<input name="title" defaultValue={t.title} required/></label>
          <label className="field">Description<textarea name="description" defaultValue={t.description}/></label>
          <div className="two"><label className="field">Priority<select name="priority" defaultValue={t.priority}>{PRIORITIES.map(v=><option key={v}>{v}</option>)}</select></label>
          <label className="field">Due date<input type="date" name="due_date" defaultValue={t.due_date} required/></label></div>
          <label className="field">Labels<input name="labels" defaultValue={t.labels}/></label>
          <div className="modal-actions left"><button className="btn primary">Save changes</button></div>
        </form>}

        <h4>Activity</h4>
        <div className="tabs small" role="tablist"><button role="tab" aria-selected={tab==='comments'} className={tab==='comments'?'on':''} onClick={()=>setTab('comments')}>Comments{comments.data?` (${comments.data.length})`:''}</button><button role="tab" aria-selected={tab==='history'} className={tab==='history'?'on':''} onClick={()=>setTab('history')}>History</button></div>
        {tab==='comments'?<>
          {!hr&&!t.archived&&<form className="comment-form" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const body=new FormData(form).get('body');if(await send(`/tasks/${t.id}/comments`,'POST',{body}))form.reset()}}>
            <Avatar name={ctx.me.name} size={32}/><div className="grow"><textarea name="body" required placeholder="Add a comment…"/><button className="btn primary">Save</button></div></form>}
          {comments.data?.length?comments.data.map(c=><div className="feed" key={c.id}><Avatar name={c.name} size={32}/><div><b>{c.name}</b> <small className="muted">{timeAgo(c.created_at)}</small><p>{c.body}</p></div></div>):<p className="muted">No comments yet.</p>}
        </>:(entries.data?.length?entries.data.map(a=><div className="feed" key={a.id}><Avatar name={a.name} size={32}/><div><b>{a.name}</b> <span>{a.action}</span><br/><small className="muted">{new Date(a.created_at).toLocaleString()}</small></div></div>):<p className="muted">No activity yet.</p>)}
      </div>

      <aside className="im-side"><h4>Details</h4>
        <dl className="details">
          <dt>Assignee</dt><dd>{mgr&&!t.archived&&!proposed?
            <select aria-label="Assignee" value={t.assignee_id||''} onChange={e=>{if(e.target.value)void send(`/tasks/${t.id}/assign`,'PATCH',{version:t.version,assignee_id:Number(e.target.value),due_date:null},'Assignee updated')}}><option value="">Unassigned</option>{people.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select>
            :<span className="assignee"><Avatar name={ctx.userName(t.assignee_id)} size={24}/>{ctx.userName(t.assignee_id)||'Unassigned'}</span>}</dd>
          <dt>Reporter</dt><dd><span className="assignee"><Avatar name={ctx.userName(t.reporter_id)} size={24}/>{ctx.userName(t.reporter_id)||'—'}</span></dd>
          <dt>Priority</dt><dd><PriorityIcon priority={t.priority} showLabel/></dd>
          <dt>Due date</dt><dd>{fmtDate(t.due_date)}</dd>
          <dt>Labels</dt><dd>{labelsOf(t).length?<span className="chips">{labelsOf(t).map(l=><span className="chip" key={l}>{l}</span>)}</span>:<span className="muted">None</span>}</dd>
          <dt>Project</dt><dd>{t.project_name}</dd>
        </dl>
        <div className="side-foot"><small className="muted">Created {fmtDate(t.created_at)}</small><small className="muted">Updated {timeAgo(t.updated_at)}</small></div>
      </aside>
    </div>
  </Modal>;
}
