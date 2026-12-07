import {configureStore} from '@reduxjs/toolkit';
import {createApi,fetchBaseQuery} from '@reduxjs/toolkit/query/react';

export type User={id:number;name:string;email?:string;employee_id?:string;role:string;team:number;organisation_id:number|null};
export type Project={id:number;name:string;team:number;organisation_id:number};
export type Task={id:string;key:string;title:string;description:string;project_id:number;project_name:string;organisation_id:number;assignee_id:number|null;reporter_id:number;status:string;priority:string;due_date:string;labels:string;reason:string;version:number;archived:number;position:number;created_at:string;updated_at:string;completed_at:string|null};
export type Entry={id:string;name:string;body?:string;action?:string;detail?:string;message?:string;read_at?:string|null;created_at:string};
export type Org={id:number;name:string;active:number;plan:'owner'|'paid'|'unpaid';show_public:number;website:string;users:number;projects:number;tasks:number};
export type Team={id:number;name:string};
export type Portal={organisation:{id:number;name:string};products:{id:number;name:string;prefix:string;tasks:{key:string;title:string;status:string;due_date:string|null}[]}[]};

export const api=createApi({
  baseQuery:fetchBaseQuery({baseUrl:'/api/v1',prepareHeaders:h=>{h.set('Authorization','Bearer '+sessionStorage.getItem('token'));return h}}),
  tagTypes:['Data'],
  endpoints:b=>({
    companyPortal:b.query<Portal,void>({query:()=>'/company-portal',providesTags:['Data']}),
    me:b.query<User,void>({query:()=>'/me'}),
    organisations:b.query<Org[],void>({query:()=>'/organisations',providesTags:['Data']}),
    teams:b.query<Team[],number>({query:i=>`/organisations/${i}/teams`,providesTags:['Data']}),
    projects:b.query<Project[],string>({query:o=>'/projects'+(o?'?organisation_id='+o:''),providesTags:['Data']}),
    users:b.query<User[],string>({query:o=>'/users'+(o?'?organisation_id='+o:''),providesTags:['Data']}),
    tasks:b.query<Task[],string>({query:o=>'/tasks'+(o?'?organisation_id='+o:''),providesTags:['Data']}),
    entries:b.query<Entry[],string>({query:p=>p,providesTags:['Data']}),
    mutate:b.mutation<unknown,{path:string;method:string;body?:unknown}>({query:({path,method,body})=>({url:path,method,body}),invalidatesTags:['Data']})
  })
});
export const store=configureStore({reducer:{[api.reducerPath]:api.reducer},middleware:g=>g().concat(api.middleware)});

export const STATUSES=['PROPOSED','TO_DO','IN_PROGRESS','REVIEW','DONE'];
export const STATUS_NAMES=['Proposed','To Do','In Progress','Review','Done'];
export const PRIORITIES=['Low','Medium','High','Urgent'];
export const label=(s:string)=>STATUS_NAMES[STATUSES.indexOf(s)]||s;
export const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
export const overdue=(t:Task)=>!!t.due_date&&t.due_date<today()&&!['DONE','PROPOSED'].includes(t.status)&&!t.archived;
export const fmtDate=(d?:string|null)=>{if(!d)return '—';const x=new Date(d.slice(0,10)+'T00:00:00');return isNaN(+x)?d:x.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})};
export const timeAgo=(iso:string)=>{const t=new Date(iso).getTime();if(isNaN(t))return iso;const s=Math.max(0,(Date.now()-t)/1000);if(s<60)return 'just now';if(s<3600)return Math.floor(s/60)+' min ago';if(s<86400)return Math.floor(s/3600)+' h ago';if(s<604800)return Math.floor(s/86400)+' d ago';return new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})};
export const labelsOf=(t:Task)=>(t.labels||'').split(',').map(x=>x.trim()).filter(Boolean);

export type Send=(path:string,method:string,body?:unknown,ok?:string)=>Promise<boolean>;
export type Ask={title:string;label?:string;confirm:string;text:boolean;danger?:boolean;run:(v:string)=>void};
export type Ctx={me:User;users:User[];projects:Project[];mgr:boolean;hr:boolean;superAdmin:boolean;open:(t:Task)=>void;transitions:(t:Task)=>string[];move:(t:Task,s:string)=>void;userName:(id:number|null)=>string|undefined};
