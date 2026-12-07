import {ChevronRight} from 'lucide-react';
import {Ctx,Project,STATUSES,PRIORITIES,Task,User,fmtDate,label,overdue} from './api';
import {Avatar,Empty,PriorityIcon,StatusLozenge} from './ui';

const STATUS_COLOR:Record<string,string>={PROPOSED:'#8777d9',TO_DO:'#97a0af',IN_PROGRESS:'#2684ff',REVIEW:'#ffab00',DONE:'#36b37e'};
const PRIO_COLOR:Record<string,string>={Urgent:'#de350b',High:'#ff5630',Medium:'#ffab00',Low:'#2684ff'};

function Row({t,ctx}:{t:Task;ctx:Ctx}){
  return <button className="dash-row" onClick={()=>ctx.open(t)}>
    <PriorityIcon priority={t.priority}/><span className="key">{t.key}</span><span className="grow ellipsis">{t.title}</span>
    <StatusLozenge status={t.status} archived={t.archived}/><span className={'due'+(overdue(t)?' late':'')}>{fmtDate(t.due_date)}</span>
  </button>;
}
function Panel({title,action,children,span}:{title:string;action?:React.ReactNode;children:React.ReactNode;span?:boolean}){
  return <section className={'panel'+(span?' span2':'')}><header><h3>{title}</h3>{action}</header>{children}</section>;
}

export default function Dashboard({me,tasks,projects,users,ctx,onFilter,go}:{me:User;tasks:Task[];projects:Project[];users:User[];ctx:Ctx;onFilter:(k:string)=>void;go:(p:string)=>void}){
  const hour=new Date().getHours();const greet=hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';
  const total=tasks.length;const late=tasks.filter(overdue);
  const counts=STATUSES.map(s=>({s,n:tasks.filter(t=>t.status===s).length}));
  const mine=tasks.filter(t=>t.assignee_id===me.id&&!['DONE','PROPOSED'].includes(t.status));
  const upcoming=tasks.filter(t=>t.due_date&&!['DONE','PROPOSED'].includes(t.status)).sort((a,b)=>a.due_date.localeCompare(b.due_date)).slice(0,6);
  const open=tasks.filter(t=>!['DONE','PROPOSED'].includes(t.status));
  const workload=users.map(u=>({u,n:open.filter(t=>t.assignee_id===u.id).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n).slice(0,6);
  const maxLoad=Math.max(1,...workload.map(w=>w.n));
  const stats:[string,string,number,string][]=[['','Total tasks',total,'#42526e'],['TO_DO','To Do',counts[1].n,STATUS_COLOR.TO_DO],['IN_PROGRESS','In Progress',counts[2].n,STATUS_COLOR.IN_PROGRESS],['REVIEW','In Review',counts[3].n,STATUS_COLOR.REVIEW],['DONE','Done',counts[4].n,STATUS_COLOR.DONE],['late','Overdue',late.length,'#de350b']];
  return <>
    <div className="greeting"><h2>{greet}, {me.name.split(' ')[0]} 👋</h2><p className="muted">Here’s what’s happening across your workspace today.</p></div>
    <div className="stats">{stats.map(([k,n,v,c])=><button key={n} className="stat" onClick={()=>onFilter(k)}><span className="stat-bar" style={{background:c}}/><small>{n}</small><strong>{v}</strong></button>)}</div>
    <div className="dash-grid">
      <Panel title="Status overview">
        {total?<><div className="stack">{counts.filter(c=>c.n).map(c=><span key={c.s} title={`${label(c.s)}: ${c.n}`} style={{width:`${100*c.n/total}%`,background:STATUS_COLOR[c.s]}}/>)}</div>
        <ul className="legend">{counts.map(c=><li key={c.s}><i style={{background:STATUS_COLOR[c.s]}}/><span className="grow">{label(c.s)}</span><b>{c.n}</b><small>{Math.round(100*c.n/total)}%</small></li>)}</ul></>:<Empty title="No tasks yet"/>}
      </Panel>
      <Panel title="Priority breakdown">
        {total?<ul className="bars">{[...PRIORITIES].reverse().map(p=>{const n=open.filter(t=>t.priority===p).length;return <li key={p}><span className="bar-label"><PriorityIcon priority={p}/>{p}</span><div className="track"><div style={{width:`${100*n/Math.max(1,open.length)}%`,background:PRIO_COLOR[p]}}/></div><b>{n}</b></li>})}</ul>:<Empty title="No open tasks"/>}
        <small className="muted">Open tasks only (excludes Proposed and Done).</small>
      </Panel>
      <Panel title="Assigned to me" action={<button className="link" onClick={()=>go('/my')}>View all <ChevronRight size={14}/></button>}>
        {mine.length?mine.slice(0,6).map(t=><Row key={t.id} t={t} ctx={ctx}/>):<Empty title="You’re all caught up" hint="Nothing open is assigned to you."/>}
      </Panel>
      <Panel title="Due soon" action={<button className="link" onClick={()=>go('/tasks')}>All tasks <ChevronRight size={14}/></button>}>
        {upcoming.length?upcoming.map(t=><Row key={t.id} t={t} ctx={ctx}/>):<Empty title="No upcoming deadlines"/>}
      </Panel>
      <Panel title="Project progress">
        {projects.length?projects.map(p=>{const a=tasks.filter(x=>x.project_id===p.id&&x.status!=='PROPOSED');const d=a.filter(x=>x.status==='DONE').length;const v=a.length?Math.round(100*d/a.length):0;
          return <div className="proj-line" key={p.id}><div className="row"><b>{p.name}</b><span className="muted">{d}/{a.length} · {v}%</span></div><div className="track"><div style={{width:v+'%',background:'var(--brand)'}}/></div></div>}):<Empty title="No projects yet"/>}
      </Panel>
      {ctx.mgr?<Panel title="Team workload">
        {workload.length?<ul className="bars">{workload.map(w=><li key={w.u.id}><span className="bar-label"><Avatar name={w.u.name} size={22}/><span className="ellipsis">{w.u.name}</span></span><div className="track"><div style={{width:`${100*w.n/maxLoad}%`,background:'#2684ff'}}/></div><b>{w.n}</b></li>)}</ul>:<Empty title="No open assignments"/>}
      </Panel>:<Panel title="Overdue">{late.length?late.slice(0,6).map(t=><Row key={t.id} t={t} ctx={ctx}/>):<Empty title="Nothing overdue" hint="Great work staying on schedule."/>}</Panel>}
    </div>
  </>;
}
