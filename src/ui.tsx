import {useEffect,type ReactNode} from 'react';
import {CheckCircle2,AlertCircle,ChevronDown,ChevronUp,ChevronsUp,Equal,UserRound,X} from 'lucide-react';
import {label} from './api';

const hue=(s:string)=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))%360;return h};

export function Avatar({name,size=24}:{name?:string|null;size?:number}){
  if(!name)return <span className="avatar unassigned" style={{width:size,height:size}} title="Unassigned"><UserRound size={Math.round(size*.58)}/></span>;
  const parts=name.trim().split(/\s+/);const ini=((parts[0]?.[0]||'')+(parts.length>1?parts[parts.length-1][0]:'')).toUpperCase();
  return <span className="avatar" title={name} style={{width:size,height:size,fontSize:Math.round(size*.42),background:`hsl(${hue(name)} 52% 42%)`}}>{ini}</span>;
}
export function StatusLozenge({status,archived}:{status:string;archived?:number}){
  const s=archived?'REJECTED':status;return <span className={'lozenge s-'+s}>{archived?'Rejected':label(status)}</span>;
}
export function PriorityIcon({priority,showLabel}:{priority:string;showLabel?:boolean}){
  const I=({Urgent:ChevronsUp,High:ChevronUp,Medium:Equal,Low:ChevronDown} as Record<string,typeof Equal>)[priority]||Equal;
  return <span className={'prio p-'+priority} title={priority+' priority'}><I size={16} strokeWidth={2.6}/>{showLabel&&<span>{priority}</span>}</span>;
}
export function ProjectIcon({name,size=20}:{name:string;size?:number}){
  return <span className="projicon" style={{width:size,height:size,fontSize:Math.round(size*.5),background:`hsl(${hue(name)} 55% 45%)`}}>{name.slice(0,1).toUpperCase()}</span>;
}
export function Modal({title,onClose,children,wide,bare}:{title?:string;onClose:()=>void;children:ReactNode;wide?:boolean;bare?:boolean}){
  useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};document.addEventListener('keydown',k);return()=>document.removeEventListener('keydown',k)},[onClose]);
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
    <section role="dialog" aria-modal="true" aria-label={title} className={'modal'+(wide?' wide':'')}>
      {!bare&&<div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18}/></button></div>}
      {children}
    </section>
  </div>;
}
export function Toast({kind,text,onClose}:{kind:'error'|'success';text:string;onClose:()=>void}){
  useEffect(()=>{const t=setTimeout(onClose,kind==='error'?7000:3500);return()=>clearTimeout(t)},[text,kind,onClose]);
  return <div className={'toast '+kind} role={kind==='error'?'alert':'status'}>{kind==='error'?<AlertCircle size={18}/>:<CheckCircle2 size={18}/>}<span>{text}</span><button className="icon-btn" aria-label="Dismiss" onClick={onClose}><X size={16}/></button></div>;
}
export function Empty({title,hint}:{title:string;hint?:string}){return <div className="empty"><b>{title}</b>{hint&&<p>{hint}</p>}</div>}
