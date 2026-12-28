import {pacData} from './pac';
import {recordLearning,learningReport,reconciliation} from './learning';
import {manualRequest} from './manual-service';
import { join,resolve } from 'node:path';
import { dashboardData,dashboardControl,validMode } from './data';
import {deskData} from './desk';
import {purchaseHistory} from './purchases';
export function handler(root:string,token:string){
  const files:Record<string,[string,string]>={'/':['index.html','text/html; charset=utf-8'],'/pac.js':['pac.js','text/javascript; charset=utf-8'],'/pac.css':['pac.css','text/css; charset=utf-8'],'/coach.js':['coach.js','text/javascript; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/map-model.js':['map-model.js','text/javascript; charset=utf-8'],'/understand.js':['understand.js','text/javascript; charset=utf-8'],'/lume.js':['lume.js','text/javascript; charset=utf-8'],'/lume.css':['lume.css','text/css; charset=utf-8'],'/manual.js':['manual.js','text/javascript; charset=utf-8'],'/desk.js':['desk.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
  return async(request:Request)=>{
    const url=new URL(request.url);
    const json=(value:unknown,status=200)=>Response.json(value,{status,headers});
    if(!['127.0.0.1','localhost'].includes(url.hostname))return json({error:'Host non consentito'},403);
    if(request.headers.get('Sec-Fetch-Site')==='cross-site')return json({error:'Origine non consentita'},403);
    const mode=url.searchParams.get('mode')??'live';
    if(!validMode(mode))return json({error:'Modalità non valida'},400);
    try{
      if(request.method==='GET'&&url.pathname==='/api/pac')return json(await pacData());
      if(request.method==='GET'&&url.pathname==='/api/learning')return json(learningReport(root,mode));
      if(request.method==='GET'&&url.pathname==='/api/reconciliation')return json(await reconciliation(root,mode));
      if(request.method==='GET'&&url.pathname==='/api/state')return json({...dashboardData(root,mode),controlToken:token});
      if(request.method==='GET'&&url.pathname==='/api/purchases')return json(await purchaseHistory(root,mode));
      if(request.method==='GET'&&url.pathname==='/api/desk')return json(await deskData(root,mode,url.searchParams.get('asset')??'ETH',url.searchParams.get('quote')??'USDC',url.searchParams.get('product')??'spot',url.searchParams.get('style')??'daily'));
      if(url.pathname.startsWith('/api/manual/')){
        const action=url.pathname.slice('/api/manual/'.length);
        if(request.headers.get('X-Control-Token')!==token)return json({error:'Token non valido'},403);
        if(action==='status'&&request.method==='GET')return json(await manualRequest(root,mode,action,null));
        if(!['prepare','confirm'].includes(action)||request.method!=='POST')return json({error:'Metodo non consentito'},405);
        if(request.headers.get('Origin')!==url.origin)return json({error:'Origine non valida'},403);
        if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON richiesto'},415);
        const body=await request.text();if(body.length>2048)return json({error:'Richiesta troppo grande'},413);
        return json(await manualRequest(root,mode,action,JSON.parse(body)));
      }
      if(url.pathname==='/api/control'){
        if(request.method!=='POST')return json({error:'Metodo non consentito'},405);
        if(request.headers.get('Origin')!==url.origin||request.headers.get('X-Control-Token')!==token)return json({error:'Origine o token non valido'},403);
        if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON richiesto'},415);
        const bodyText=await request.text();if(bodyText.length>1024)return json({error:'Richiesta troppo grande'},413);
        const body=JSON.parse(bodyText);
        return json(dashboardControl(root,mode,body.action,body.style,body.profile));
      }
      if(request.method==='GET'&&url.pathname==='/workspace.js')return new Response(Bun.file(join(root,'dashboard','public','workspace.js')),{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
      if(request.method==='GET'&&files[url.pathname]){
        const [file,type]=files[url.pathname];return new Response(Bun.file(join(root,'dashboard','public',file)),{headers:{...headers,'Content-Type':type}});
      }
      return json({error:'Risorsa non disponibile'},404);
    }catch(error:any){return json({error:(['/api/control','/api/desk'].includes(url.pathname)||url.pathname.startsWith('/api/manual/'))?String(error.message):'Dati temporaneamente non disponibili'},409);}
  };
}
if(import.meta.main){
  const root=resolve(import.meta.dir,'..'),token=crypto.randomUUID()+crypto.randomUUID();
  const server=Bun.serve({hostname:'127.0.0.1',port:8787,fetch:handler(root,token)});
  await Bun.write(join(root,'outputs','Dashboard-servizio.json'),JSON.stringify({url:server.url.origin,pid:process.pid,startedAt:new Date().toISOString()},null,2));
  const learn=()=>{for(const mode of ['live','demo']){try{recordLearning(root,mode);}catch{console.error('Pagella: registrazione non disponibile per '+mode);}}};learn();setInterval(learn,30000);
  console.log('Dashboard locale: '+server.url.origin);
}
