import {createRoot} from 'react-dom/client';
import {Provider} from 'react-redux';
import {BrowserRouter} from 'react-router-dom';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/600.css';
import './index.css';
import './timeline.css';
import {api,store} from './api';
import App from './App';
import CompanyPortal,{logout} from './CompanyPortal';
import Login from './Login';
import Customers from './Customers';

function Workspace(){
  const me=api.useMeQuery();
  if(me.isLoading)return <div className="splash"><div className="logo big">iverto<span>.ai</span></div><p className="muted">Loading workspace…</p></div>;
  if(!me.data)return <div className="splash"><div className="card"><h3>Session unavailable</h3><p className="muted">Your session has expired or the server could not be reached.</p><button className="btn primary" onClick={logout}>Return to login</button></div></div>;
  return me.data.role==='Company'?<CompanyPortal/>:<App me={me.data}/>;
}
createRoot(document.getElementById('root')!).render(<Provider store={store}><BrowserRouter>{location.pathname==='/customers'?<Customers/>:sessionStorage.getItem('token')?<Workspace/>:<Login/>}</BrowserRouter></Provider>);
