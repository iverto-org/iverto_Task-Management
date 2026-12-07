import {useCallback,useEffect,useRef,useState} from 'react';
import {NavLink,useLocation,useNavigate} from 'react-router-dom';
import {Bell,Building2,KeyRound,CalendarRange,Columns3,Inbox,LayoutDashboard,ListTodo,LogOut,Menu,Plus,Search,UserRound,X} from 'lucide-react';
import {Ask,Ctx,PRIORITIES,STATUSES,Task,User,api,label,overdue,timeAgo} from './api';
import {Avatar,Empty,ProjectIcon,Toast} from './ui';
import Dashboard from './Dashboard';
import {BoardView,ListView} from './Board';
import {AskDialog,CreateModal,TaskModal} from './TaskDetail';
import OrgPanel from './OrgPanel';
import ProjectTimeline from './ProjectTimeline';
import {logout} from './CompanyPortal';
import ChangePassword from './ChangePassword';

const TITLES:Record<string,string>={'/':'Dashboard','/board':'Board','/tasks':'All tasks','/my':'My tasks','/proposals':'Task proposals','/timeline':'Project timeline','/organisations':'Organisations'};
const blank={project:'',search:'',status:'',priority:'',assignee:'',late:false,mine:false};

export default function App({me:u}:{me:User}){
  const nav=useNavigate();const page=useLocation().pathname;
  const [org,setOrg]=useState('');
  const orgs=api.useOrganisationsQuery();
  const {currentData:projects=[]}=api.useProjectsQuery(org);
  const {currentData:users=[]}=api.useUsersQuery(org);
  const q=api.useTasksQuery(org,{pollingInterval:4000});
  const notices=api.useEntriesQuery('/notifications',{pollingInterval:4000});
  const [mutate]=api.useMutateMutation();
  const [f,setF]=useState(blank);const patch=(p:Partial<typeof blank>)=>setF(s=>({...s,...p}));
  const [modal,setModal]=useState<{type:'task';id:string}|{type:'create'}|null>(null);
  const [ask,setAsk]=useState<Ask|null>(null);
  const [pop,setPop]=useState<''|'notif'|'user'>('');
  const [pwd,setPwd]=useState(false);
  const [toast,setToast]=useState<{kind:'error'|'success';text:string}|null>(null);
  const [collapsed,setCollapsed]=useState(localStorage.getItem('iverto.sidebar.collapsed')==='true');
  const searchRef=useRef<HTMLInputElement>(null);

  const superAdmin=u.role==='Super Admin';const mgr=superAdmin||u.role==='Admin'||u.role==='Team Lead';const hr=u.role==='HR';
  const taskCreator=u.role==='Admin'||u.role==='Team Lead';
  const canCreate=!hr&&page!=='/organisations'&&projects.length>0;
  const openCreate=()=>{
    if(projects.length>0){setModal({type:'create'});return}
    setToast({kind:'error',text:u.role==='Admin'?'Create a team and a project first (Organisations page), then you can create tasks.':'No project yet. Ask your company admin to create a project first.'});
  };
  const all=q.currentData||[];
  const unread=notices.data?.filter(n=>!n.read_at).length||0;
  const userName=useCallback((id:number|null)=>id==null?undefined:users.find(v=>v.id===id)?.name,[users]);
  const selected=modal?.type==='task'?all.find(x=>x.id===modal.id):undefined;
  const scoped=all.filter(x=>!x.archived&&(u.role!=='Developer'||x.assignee_id===u.id));
  const proposals=all.filter(x=>x.status==='PROPOSED'&&!x.archived).length;
  const visible=all.filter(x=>(!x.archived||page==='/proposals')&&(!f.project||x.project_id===+f.project)&&(!f.status||x.status===f.status)&&(!f.priority||x.priority===f.priority)&&(!f.assignee||String(x.assignee_id)===f.assignee)&&(!f.mine||x.assignee_id===u.id)&&(!f.late||overdue(x))&&(!f.search||(x.title+' '+x.key).toLowerCase().includes(f.search.toLowerCase()))&&(page!=='/my'||x.assignee_id===u.id)&&(page!=='/proposals'||x.status==='PROPOSED'));
  const assignees=users.filter(v=>all.some(x=>x.assignee_id===v.id&&!x.archived)).slice(0,7);
  const filtered=JSON.stringify(f)!==JSON.stringify(blank);

  const send=useCallback(async(path:string,method:string,body?:unknown,ok?:string)=>{
    try{await mutate({path,method,body}).unwrap();if(ok)setToast({kind:'success',text:ok});return true}
    catch(e){const v=e as {data?:{detail?:unknown}};setToast({kind:'error',text:typeof v.data?.detail==='string'?v.data.detail:JSON.stringify(v.data?.detail||'Request failed')});void q.refetch();return false}
  },[mutate,q]);
  function transitions(x:Task){
    if(hr||x.archived||(!mgr&&x.assignee_id!==u.id))return [];
    return ({TO_DO:['IN_PROGRESS'],IN_PROGRESS:['TO_DO','REVIEW'],REVIEW:mgr?['IN_PROGRESS','DONE']:[],DONE:mgr?['IN_PROGRESS']:[]} as Record<string,string[]>)[x.status]||[];
  }
  function move(x:Task,s:string){
    if(!transitions(x).includes(s)){setToast({kind:'error',text:'This transition is not permitted'});return}
    const go=(comment:string)=>void send(`/tasks/${x.id}/status`,'PATCH',{version:x.version,status:s,comment});
    if(x.status==='REVIEW'&&s==='IN_PROGRESS'){setAsk({title:'Send back for correction',label:'Correction reason',confirm:'Send back',text:true,run:go});return}
    if(x.status==='DONE'){setAsk({title:'Reopen this task?',confirm:'Reopen',text:false,run:()=>go('')});return}
    go('');
  }
  const ctx:Ctx={me:u,users,projects,mgr,hr,superAdmin,open:x=>setModal({type:'task',id:x.id}),transitions,move,userName};

  useEffect(()=>{
    const k=(e:KeyboardEvent)=>{const el=e.target as HTMLElement;if(['INPUT','TEXTAREA','SELECT'].includes(el.tagName)||e.metaKey||e.ctrlKey||e.altKey)return;
      if(e.key==='/'){e.preventDefault();searchRef.current?.focus()}
      if(e.key==='c'&&canCreate&&!modal&&!ask){e.preventDefault();setModal({type:'create'})}};
    document.addEventListener('keydown',k);return()=>document.removeEventListener('keydown',k);
  },[canCreate,modal,ask]);
  const closeToast=useCallback(()=>setToast(null),[]);

  const navItems:[string,string,typeof Bell,number?][]=[['/','Dashboard',LayoutDashboard],...(!hr?[['/my','My tasks',UserRound] as [string,string,typeof Bell]]:[]),['/board','Board',Columns3],['/tasks','All tasks',ListTodo],['/proposals','Proposals',Inbox,proposals],['/timeline','Timeline',CalendarRange],...(superAdmin||u.role==='Admin'?[['/organisations','Organisations',Building2] as [string,string,typeof Bell]]:[])];
  const showFilters=['/board','/tasks','/my','/proposals'].includes(page);
  const projName=projects.find(p=>String(p.id)===f.project)?.name;
  const dashFilter=(k:string)=>{setF({...blank,status:k&&k!=='late'?k:'',late:k==='late'});nav('/tasks')};

  return <div className={'app'+(collapsed?' collapsed':'')}>
    <header className="topbar">
      <button className="icon-btn" aria-label="Toggle sidebar" onClick={()=>{setCollapsed(!collapsed);localStorage.setItem('iverto.sidebar.collapsed',String(!collapsed))}}><Menu size={20}/></button>
      <div className="logo">iverto<span>.ai</span></div>
      <label className="tb-search"><Search size={16}/><input ref={searchRef} placeholder="Search tasks  ( / )" value={f.search} onChange={e=>{patch({search:e.target.value});if(!['/board','/tasks','/my','/proposals'].includes(page))nav('/tasks')}}/>{f.search&&<button className="icon-btn" aria-label="Clear search" onClick={()=>patch({search:''})}><X size={14}/></button>}</label>
      {(canCreate||taskCreator)&&<button className="btn primary" onClick={openCreate}><Plus size={16}/>{mgr?'Create':'Propose'}</button>}
      <div className="grow"/>
      {superAdmin?<select className="org-select" aria-label="Select organisation" value={org} onChange={e=>{setOrg(e.target.value);patch({project:''});setModal(null)}}><option value="">All organisations</option>{orgs.data?.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>:<span className="org-name">{orgs.data?.[0]?.name}</span>}
      <div className="popwrap"><button className="icon-btn" aria-label="Notifications" onClick={()=>setPop(pop==='notif'?'':'notif')}><Bell size={20}/>{unread>0&&<span className="dot">{unread>9?'9+':unread}</span>}</button>
        {pop==='notif'&&<><div className="scrim" onClick={()=>setPop('')}/><div className="popover notif"><div className="pop-head"><b>Notifications</b>{unread>0&&<button className="link" onClick={()=>void send('/notifications/read','POST')}>Mark all read</button>}</div>
          <div className="pop-body">{notices.data?.length?notices.data.map(n=><div key={n.id} className={'notice'+(n.read_at?'':' new')}><p>{n.message}</p><small className="muted">{timeAgo(n.created_at)}</small></div>):<Empty title="No notifications"/>}</div></div></>}</div>
      <div className="popwrap"><button className="avatar-btn" aria-label="Account" onClick={()=>setPop(pop==='user'?'':'user')}><Avatar name={u.name} size={32}/></button>
        {pop==='user'&&<><div className="scrim" onClick={()=>setPop('')}/><div className="popover user"><div className="user-card"><Avatar name={u.name} size={40}/><div><b>{u.name}</b><small className="muted">{u.role}</small></div></div><button className="menu-item" onClick={()=>{setPop('');setPwd(true)}}><KeyRound size={16}/>Change password</button><button className="menu-item" onClick={logout}><LogOut size={16}/>Sign out</button></div></>}</div>
    </header>

    <aside className="sidebar">
      <nav>{navItems.map(([path,name,Icon,badge])=><NavLink key={path} to={path} end title={name} className="side-link"><Icon size={18}/><span>{name}</span>{!!badge&&<em className="count">{badge}</em>}</NavLink>)}</nav>
      {projects.length>0&&<div className="side-projects"><p className="side-title">Projects</p>
        {projects.map(p=><button key={p.id} className={'side-link'+(f.project===String(p.id)&&page==='/board'?' active':'')} title={p.name} onClick={()=>{patch({project:String(p.id)});nav('/board')}}><ProjectIcon name={p.name} size={20}/><span>{p.name}</span></button>)}</div>}
    </aside>

    <main className="main"><div className="page">
      <div className="page-head">
        <nav className="crumbs" aria-label="Breadcrumb"><span>Workspace</span><span className="sep">/</span>{page==='/board'&&projName?<><span>{projName}</span><span className="sep">/</span></>:null}<span>{TITLES[page]||'Page'}</span></nav>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
          <h1>{page==='/board'&&projName?`${projName} board`:TITLES[page]||'Page'}</h1>
          {taskCreator&&<button className="btn primary" onClick={openCreate}><Plus size={16}/>Create task</button>}
        </div>
        {['/board','/tasks','/timeline'].includes(page)&&<div className="tabs">{[['/board','Board'],['/tasks','List'],['/timeline','Timeline']].map(([p,n])=><NavLink key={p} to={p} className="tab">{n}</NavLink>)}</div>}
      </div>

      {page==='/organisations'&&(superAdmin||u.role==='Admin')?<OrgPanel orgs={orgs.data||[]} superAdmin={superAdmin} send={send} select={o=>{setOrg(String(o));patch({project:''});setModal(null)}}/>
      :page==='/timeline'?<ProjectTimeline role={u.role}/>
      :page==='/'?(q.isLoading?<p className="muted">Loading dashboard…</p>:q.isError?<div className="card"><p>Couldn’t load tasks. Check your connection, then retry.</p><button className="btn primary" onClick={()=>q.refetch()}>Retry</button></div>:<Dashboard me={u} tasks={scoped} projects={projects} users={users} ctx={ctx} onFilter={dashFilter} go={nav}/>)
      :<>
        {showFilters&&<div className="filterbar">
          <label className="mini-search"><Search size={14}/><input placeholder="Filter tasks" value={f.search} onChange={e=>patch({search:e.target.value})}/></label>
          {assignees.length>0&&<div className="avatar-group" aria-label="Filter by assignee">{assignees.map(v=><button key={v.id} className={'ag'+(f.assignee===String(v.id)?' on':'')} title={v.name} aria-pressed={f.assignee===String(v.id)} onClick={()=>patch({assignee:f.assignee===String(v.id)?'':String(v.id)})}><Avatar name={v.name} size={28}/></button>)}</div>}
          <select value={f.project} onChange={e=>patch({project:e.target.value})} aria-label="Project"><option value="">All projects</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
          {page!=='/board'&&page!=='/proposals'&&<select value={f.status} onChange={e=>patch({status:e.target.value})} aria-label="Status"><option value="">All statuses</option>{STATUSES.map(s=><option key={s} value={s}>{label(s)}</option>)}</select>}
          <select value={f.priority} onChange={e=>patch({priority:e.target.value})} aria-label="Priority"><option value="">All priorities</option>{PRIORITIES.map(s=><option key={s}>{s}</option>)}</select>
          {!hr&&page!=='/my'&&<button className={'toggle'+(f.mine?' on':'')} aria-pressed={f.mine} onClick={()=>patch({mine:!f.mine})}>Only my tasks</button>}
          <button className={'toggle'+(f.late?' on':'')} aria-pressed={f.late} onClick={()=>patch({late:!f.late})}>Overdue</button>
          {filtered&&<button className="link" onClick={()=>setF(blank)}>Clear filters</button>}
        </div>}
        {q.isLoading?<p className="muted">Loading tasks…</p>:q.isError?<div className="card"><p>Couldn’t load tasks.</p><button className="btn primary" onClick={()=>q.refetch()}>Retry</button></div>
        :page==='/board'?<BoardView tasks={visible} ctx={ctx}/>:<ListView tasks={visible} ctx={ctx}/>}
      </>}
    </div></main>

    {modal?.type==='create'&&<CreateModal ctx={ctx} mgr={mgr} send={send} onClose={()=>setModal(null)}/>}
    {selected&&<TaskModal t={selected} ctx={ctx} send={send} ask={setAsk} onClose={()=>setModal(null)}/>}
    {pwd&&<ChangePassword onClose={()=>setPwd(false)}/>}
    {ask&&<AskDialog ask={ask} onClose={()=>setAsk(null)}/>}
    {toast&&<Toast kind={toast.kind} text={toast.text} onClose={closeToast}/>}
  </div>;
}
