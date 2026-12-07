import {useState} from 'react';
import {DndContext,DragEndEvent,DragStartEvent,PointerSensor,TouchSensor,useDraggable,useDroppable,useSensor,useSensors} from '@dnd-kit/core';
import {Check} from 'lucide-react';
import {Ctx,STATUSES,Task,fmtDate,label,labelsOf,overdue} from './api';
import {Avatar,Empty,PriorityIcon,StatusLozenge} from './ui';

function TaskCard({t,ctx}:{t:Task;ctx:Ctx}){
  const locked=!ctx.transitions(t).length;
  const d=useDraggable({id:t.id,disabled:locked});
  const late=overdue(t);
  return <article ref={d.setNodeRef} {...d.listeners} {...d.attributes} tabIndex={0}
    className={'tcard'+(d.isDragging?' dragging':'')+(locked?' locked':'')}
    style={{transform:d.transform?`translate(${d.transform.x}px,${d.transform.y}px)`:undefined}}
    onClick={()=>ctx.open(t)} onKeyDown={e=>{if(e.key==='Enter')ctx.open(t)}}>
    <p className="tc-title">{t.title}</p>
    {labelsOf(t).length>0&&<div className="chips">{labelsOf(t).slice(0,3).map(l=><span className="chip" key={l}>{l}</span>)}</div>}
    <div className="tc-foot">
      <span className="tc-key"><span className="ttype"><Check size={10} strokeWidth={4}/></span>{t.key}</span>
      <span className="tc-meta">
        {t.due_date&&<span className={'duechip'+(late?' late':'')} title={late?'Overdue':'Due date'}>{fmtDate(t.due_date).replace(/ \d{4}$/,'')}</span>}
        <PriorityIcon priority={t.priority}/>
        <Avatar name={ctx.userName(t.assignee_id)} size={24}/>
      </span>
    </div>
  </article>;
}

function Column({status,count,valid,children}:{status:string;count:number;valid:boolean|null;children:React.ReactNode}){
  const d=useDroppable({id:status});
  const cls='col'+(d.isOver&&valid?' over':'')+(valid===true?' valid':'')+(valid===false?' invalid':'');
  return <section ref={d.setNodeRef} className={cls}>
    <h3 className="col-head"><span>{label(status)}</span><span className="count">{count}</span></h3>
    <div className="col-body">{children}{!count&&<p className="col-empty">No tasks</p>}</div>
  </section>;
}

export function BoardView({tasks,ctx}:{tasks:Task[];ctx:Ctx}){
  const [active,setActive]=useState<Task|null>(null);
  const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(TouchSensor,{activationConstraint:{delay:180,tolerance:8}}));
  const start=(e:DragStartEvent)=>setActive(tasks.find(t=>t.id===e.active.id)||null);
  const end=(e:DragEndEvent)=>{const x=tasks.find(t=>t.id===e.active.id);setActive(null);if(x&&e.over&&x.status!==e.over.id)ctx.move(x,String(e.over.id))};
  return <DndContext sensors={sensors} onDragStart={start} onDragEnd={end} onDragCancel={()=>setActive(null)}>
    <div className="board">{STATUSES.map(s=>{const items=tasks.filter(x=>x.status===s);
      const valid=active?(active.status===s?null:ctx.transitions(active).includes(s)):null;
      return <Column key={s} status={s} count={items.length} valid={valid}>{items.map(x=><TaskCard key={x.id} t={x} ctx={ctx}/>)}</Column>})}</div>
  </DndContext>;
}

export function ListView({tasks,ctx}:{tasks:Task[];ctx:Ctx}){
  if(!tasks.length)return <div className="card"><Empty title="No matching tasks" hint="Try changing or clearing your filters."/></div>;
  return <div className="card tablewrap"><table className="table"><thead><tr><th>Key</th><th>Summary</th><th>Status</th><th>Assignee</th><th>Priority</th><th>Project</th><th>Due date</th></tr></thead>
    <tbody>{tasks.map(t=>{const name=ctx.userName(t.assignee_id);return <tr key={t.id} onClick={()=>ctx.open(t)} tabIndex={0} onKeyDown={e=>{if(e.key==='Enter')ctx.open(t)}}>
      <td className="key"><span className="ttype"><Check size={10} strokeWidth={4}/></span>{t.key}</td>
      <td className="summary">{t.title}</td>
      <td><StatusLozenge status={t.status} archived={t.archived}/></td>
      <td><span className="assignee"><Avatar name={name} size={22}/>{name||'Unassigned'}</span></td>
      <td><PriorityIcon priority={t.priority} showLabel/></td>
      <td>{t.project_name}</td>
      <td className={overdue(t)?'late':''}>{fmtDate(t.due_date)}</td>
    </tr>})}</tbody></table></div>;
}
