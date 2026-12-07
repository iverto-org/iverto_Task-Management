// Small CSV reader: handles quotes, commas inside quotes, CRLF and a UTF-8 BOM.
export function parseCsv(text:string):string[][]{
  const rows:string[][]=[];let row:string[]=[];let cell='';let quoted=false;
  const src=text.replace(/^﻿/,'');
  for(let i=0;i<src.length;i++){
    const c=src[i];
    if(quoted){
      if(c==='"'){if(src[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c;
    }else if(c==='"')quoted=true;
    else if(c===','){row.push(cell);cell=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&src[i+1]==='\n')i++;row.push(cell);cell='';if(row.some(x=>x.trim()))rows.push(row);row=[]}
    else cell+=c;
  }
  row.push(cell);if(row.some(x=>x.trim()))rows.push(row);
  return rows;
}

const ALIASES:Record<string,string>={
  employeeid:'employee_id',empid:'employee_id',id:'employee_id',
  email:'email',emailid:'email',mail:'email',mailid:'email',
  password:'password',defaultpassword:'password',initialpassword:'password',
  name:'name',employeename:'name',fullname:'name',
  role:'role',team:'team',
};
export type ImportRow={employee_id:string;email:string;password:string;name:string;role:string;team:string};

export function csvToEmployees(text:string):{rows:ImportRow[];missing:string[]}{
  const table=parseCsv(text);
  if(!table.length)return {rows:[],missing:['email','password']};
  const keys=table[0].map(h=>ALIASES[h.toLowerCase().replace(/[^a-z]/g,'')]||'');
  const missing=['email','password'].filter(k=>!keys.includes(k));
  const rows=table.slice(1).map(r=>{
    const o:Record<string,string>={employee_id:'',email:'',password:'',name:'',role:'',team:''};
    keys.forEach((k,i)=>{if(k)o[k]=(r[i]||'').trim()});
    return o as ImportRow;
  });
  return {rows,missing};
}

export const CSV_TEMPLATE='employee_id,name,email,password,role,team\nEMP001,Asha Rao,asha@company.com,ChangeMe@2026,Developer,Engineering\nEMP002,Ravi Kumar,ravi@company.com,ChangeMe@2026,Team Lead,Engineering\nEMP003,Meena S,meena@company.com,ChangeMe@2026,HR,\n';
