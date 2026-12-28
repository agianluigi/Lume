import { Database } from 'bun:sqlite';
import { existsSync,readFileSync } from 'node:fs';
import { join } from 'node:path';
import {DEFAULT_PROFILE,features,validateProfile} from '../src/decision-model';
import {aiData} from './ai';
const modes=['live','paper','fake','demo'];
export const validMode=(mode:string)=>modes.includes(mode);
const parse=(text:string|null,fallback:any=null)=>{try{return text?JSON.parse(text):fallback;}catch{return fallback;}};
const num=(x:any)=>x!==null&&x!==''&&Number.isFinite(Number(x))?Number(x):null;
export function dashboardData(root:string,mode:string){
  if(!validMode(mode))throw new Error('Modalità non valida');
  const file=join(root,'state',mode,'agent.sqlite');
  const configFile=existsSync(join(root,'config.local.json'))?'config.local.json':'config.json';
  const config=parse(readFileSync(join(root,configFile),'utf8'),{});
  const risk=config.risk??{};
  const settings={budget:num(risk.budget),orderEUR:num(risk.orderEUR),maxAssetBps:num(risk.maxAssetBps),maxTotalBps:num(risk.maxTotalBps),maxLossEUR:num(risk.maxLossEUR),stopBps:num(risk.stopBps),takeProfitBps:num(risk.takeProfitBps),maxHoldHours:num(risk.maxHoldHours),maxBuysPerDay:num(risk.maxBuysPerDay),maxSpreadBps:num(risk.maxSpreadBps),feeBps:num(config.feeBps)};
  const blank={mode,serverTime:Date.now(),available:false,settings,ai:aiData(root,mode),assets:[],runs:[],events:[],orders:[],equityHistory:[]};
  if(!existsSync(file))return blank;
  const db=new Database(file,{readonly:true});
  try{return db.transaction(()=>{
    let corrupt=false;
    const parse=(text:string|null,fallback:any=null)=>{try{return text?JSON.parse(text):fallback;}catch{corrupt=true;return fallback;}};
    const get=(key:string)=>parse((db.query('SELECT value FROM kv WHERE key=?').get(key) as any)?.value);
    const runtime=get('runtime'),baton=get('baton'),durablePortfolio=get('portfolio');
    const portfolio=baton?.portfolio??durablePortfolio;
    const checkpointPending=!!baton?.portfolio&&JSON.stringify(baton.portfolio)!==JSON.stringify(durablePortfolio);
    const snapshot=get('marketSnapshot'),analysis=get('analyses')??[];
    const rawRuns=(db.query('SELECT result FROM runs ORDER BY rowid DESC LIMIT 1440').all() as any[]).map(r=>parse(r.result)).filter(Boolean);
    const runs=rawRuns.slice(0,40).map(r=>({id:r.runId,at:r.at,status:r.status,style:r.style,messages:r.messages??[],ordersCount:r.orders?.length??0,equity:num(r.equity)}));
    const orders=(db.query('SELECT id,status,payload FROM orders ORDER BY rowid DESC LIMIT 50').all() as any[]).map(r=>{
      const p=parse(r.payload,{})??{},o=p.proposal??p;
      return {id:r.id,status:r.status,instId:o.instId,side:o.side,qty:o.qty,reason:o.reason,price:p.execution?.avgPx??p.price??null,filledQty:p.execution?.accFillSz??(r.status==='filled'?p.qty:null),at:p.created??null};
    });
    const events=(db.query('SELECT at,kind,body FROM events ORDER BY id DESC LIMIT 30').all() as any[]).map(r=>{const body=parse(r.body,{});return {at:r.at,kind:r.kind,message:body.message??body.action??body.slot??r.kind};});
    const positions=Object.values(portfolio?.positions??{}).map((p:any)=>({instId:p.instId,qty:p.qty,cost:p.cost,opened:p.opened,style:p.style,stopBps:p.stopBps,takeProfitBps:p.takeProfitBps,maxHoldHours:p.maxHoldHours}));
    const age=Date.now()-Date.parse(runtime?.heartbeat);
    const stale=runtime?.status==='running'&&(!Number.isFinite(age)||age>90000||age< -5000);
    const issues:string[]=[];
    if(corrupt)issues.push('archive_corrupt');
    if(checkpointPending)issues.push('checkpoint_pending');
    if(stale||!runtime||runtime.status!=='running')issues.push('worker_stale');
    if(get('cycleHealth')?.status==='failed')issues.push('cycle_failed');
    if(baton?.status==='reconciliation_required')issues.push('reconciliation_required');
    if(get('stopHealth')?.ok===false)issues.push('stop_unconfirmed');
    if(snapshot&&Date.now()-Date.parse(snapshot.receivedAt)>120000)issues.push('market_stale');
    return {...blank,available:true,health:{ok:issues.length===0,issues},aiPolicy:get('aiPolicy')??'shadow',aiGate:get('aiGate'),stopHealth:get('stopHealth'),settings:{...settings,feeBps:get('verifiedFeeBps')??settings.feeBps},
      runtime:runtime?{status:stale?'stale':runtime.status,heartbeat:runtime.heartbeat,executionEnabled:runtime.executionEnabled??false}:null,
      executionPolicy:get('executionPolicy')??'automatic',effectiveStyle:get('decisionSnapshot')?.style??baton?.style??config.style,
      paused:!!get('paused'),halted:!!get('halted'),stopRequested:!!get('schedulerStop'),requestedStyle:get('requestedStyle'),
      portfolio:portfolio?{cash:num(portfolio.cash),initial:num(portfolio.initial),fees:num(portfolio.fees),realized:num(portfolio.realized),positions}:null,
      last:baton?{id:baton.runId,at:baton.at,status:baton.status,style:baton.style,equity:num(baton.equity),messages:baton.messages??[],ordersCount:baton.orders?.length??0}:null,
      snapshotAt:snapshot?.receivedAt??null,warnings:snapshot?.warnings??[],decisionSnapshot:get('decisionSnapshot'),decisionProfile:get('decisionProfile')??DEFAULT_PROFILE,features,
      assets:(snapshot?.items??[]).map((m:any)=>({instId:m.instId,asset:m.asset,bid:num(m.bid),ask:num(m.ask),ts:m.ts,barMs:m.barMs,min:m.min,step:m.step,candles:(m.candles??[]).slice(-100),analyses:analysis.find((a:any)=>a.instId===m.instId)?.analyses??[]})),
      runs,orders,events,equityHistory:rawRuns.reverse().map(r=>({t:Date.parse(r.at),v:num(r.equity)})).filter(x=>Number.isFinite(x.t)&&x.v!==null)};
  }).deferred();}finally{db.close();}
}
export function dashboardControl(root:string,mode:string,action:string,style?:string,profile?:any){
  if(!validMode(mode)||!['pause','resume','stop','style','weights'].includes(action))throw new Error('Comando non valido');
  if(action==='weights'){validateProfile(profile);profile={...profile,version:'human-'+crypto.randomUUID()};}
  if(action==='style'&&!['daily','selective'].includes(style??''))throw new Error('Stile non valido');
  const file=join(root,'state',mode,'agent.sqlite');if(!existsSync(file))throw new Error('Ambiente non inizializzato');
  const db=new Database(file,{readwrite:true});db.exec('PRAGMA busy_timeout=1500');
  try{return db.transaction(()=>{
    const get=(key:string)=>parse((db.query('SELECT value FROM kv WHERE key=?').get(key) as any)?.value);
    const put=(key:string,value:any)=>db.query('INSERT INTO kv VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));
    const runtime=get('runtime');
    if(action==='resume'){
      if(get('halted'))throw new Error('Blocco di rischio attivo: la dashboard non può rimuoverlo');
      if(runtime?.status!=='running'||Date.now()-Date.parse(runtime.heartbeat)>90000||get('schedulerStop'))throw new Error('Bot fermo o non raggiungibile: serve riavviarlo prima di riabilitare gli ingressi');
      put('paused',false);
    }
    if(action==='pause')put('paused',true);
    if(action==='stop'){put('paused',true);put('schedulerStop',true);}
    if(action==='style')put('requestedStyle',style);
    if(action==='weights')put('decisionProfile',profile);
    const message=action==='pause'?'Intervento umano: nuovi acquisti sospesi; uscite attive.':action==='resume'?'Intervento umano: nuovi ingressi riabilitati.':action==='stop'?'Intervento umano: arresto completo richiesto; nessuna liquidazione automatica.':`Intervento umano: ${style==='daily'?'Daily':'Pochi trade'} richiesto per le nuove operazioni.`;
    const resultMessage=action==='weights'?'Pesi salvati: dal prossimo ciclo per nuovi ingressi. Le posizioni esistenti conservano il profilo iniziale.':message;
    db.query('INSERT INTO events(at,kind,body) VALUES (?,?,?)').run(new Date().toISOString(),'human_control',JSON.stringify({action,message:resultMessage,profile:action==='weights'?profile:undefined}));
    return {ok:true,message:resultMessage};
  }).immediate();}finally{db.close();}
}
