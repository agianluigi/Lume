import {randomUUID} from 'node:crypto';
import {Store} from './store';
import {OKX} from './okx';
import {fill} from './ledger';
import {dec,fmt,div,bps,floorStep} from './money';
import type {Config,Market,Portfolio} from './types';
type Stop={id:string;instId:string;opened:number;qty:string;trigger:string;state:string;algoId?:string};
const key=(id:string)=>'exchange-stop:'+id;
const saved=(s:Store):Stop[]=>(s.db.query("SELECT value FROM kv WHERE key LIKE 'exchange-stop:%'").all() as any[]).map(r=>JSON.parse(r.value));

// Never infer an exchange fill from a balance difference: personal holdings share the account.
async function inspect(s:Store,api:OKX,c:Config,p:Portfolio,r:Stop,now:number){
 const remote=(await api.stopDetails(r.id))[0];
 if(!remote||remote.instId!==r.instId||remote.side!=='sell'||remote.algoClOrdId!==r.id)throw new Error('Stop non identificabile');
 r.algoId=remote.algoId;
 if(remote.state==='effective'){
  const ids=[...new Set<string>(remote.ordIdList?.length?remote.ordIdList:remote.ordId?[remote.ordId]:[])];
  if(!ids.length)throw new Error('Esecuzione stop non ancora disponibile');
  for(const id of ids){
   const execution=(await api.orderById(r.instId,id))[0];
   if(!execution||execution.instId!==r.instId||execution.side!=='sell'||!['filled','canceled'].includes(execution.state))throw new Error('Esecuzione stop non definitiva');
   const orderKey='stop:'+id;
   s.atomic(()=>{
    if(s.db.query('SELECT id FROM orders WHERE id=?').get(orderKey))return;
    const draft=structuredClone(p),q=dec(execution.accFillSz||'0'),fee=dec(execution.fee||'0'),asset=r.instId.split('-')[0];
    const proposal={instId:r.instId,side:'sell' as const,qty:fmt(q),signal:orderKey,reason:'Stop eseguito su OKX'};
    if(fee!==0n&&!['EUR',asset].includes(execution.feeCcy))throw new Error('Commissione stop non supportata');
    if(q>0n){if(draft.positions[r.instId]?.opened!==r.opened)throw new Error('Posizione stop incongruente');fill(draft,c,proposal,execution.avgPx,fmt(q),execution.feeCcy==='EUR'?fmt(-fee):'0',now,execution.feeCcy===asset?fmt(-fee):'0');}
    s.db.query('INSERT INTO orders VALUES (?,?,?,?)').run(orderKey,orderKey,JSON.stringify({proposal,execution,created:now}),'filled');
    s.put('portfolio',draft);Object.assign(p,draft);
   });
  }
  r.state='settled';s.put(key(r.id),r);return 'settled';
 }
 if(remote.state==='canceled'){r.state='canceled';s.put(key(r.id),r);return 'canceled';}
 if(remote.state!=='live'||dec(remote.sz)!==dec(r.qty)||dec(remote.slTriggerPx)!==dec(r.trigger)||remote.slOrdPx!=='-1')throw new Error('Stop assente, fallito o non conforme');
 r.state='live';s.put(key(r.id),r);return 'live';
}

export async function syncStops(s:Store,api:OKX,c:Config,p:Portfolio,items:Market[],now:number,messages:string[],execute:boolean){
 if(!execute)return {ok:true,exited:false};
 let ok=true,exited=false;
 const rows=saved(s);
 for(const r of rows.filter(r=>!['settled','canceled'].includes(r.state))){
  try{
   const state=await inspect(s,api,c,p,r,now);if(state==='settled')exited=true;
   if(state==='live'&&!p.positions[r.instId]){
    await api.cancelStop(r.instId,r.algoId!);
    if(await inspect(s,api,c,p,r,now)!=='canceled')throw new Error('Stop orfano non cancellato');
   }
  }catch{ok=false;messages.push(r.instId+': stop exchange da riconciliare; nessun reinvio automatico');}
 }
 for(const pos of Object.values(p.positions)){
  const active=rows.find(r=>r.instId===pos.instId&&r.opened===pos.opened&&!['settled','canceled'].includes(r.state));
  if(active){if(active.state!=='live')ok=false;continue;}
  // An unresolved regular sell must settle before protecting its residual quantity.
  const pending=(s.db.query("SELECT payload FROM orders WHERE status IN ('prepared','unknown','accepted')").all() as any[]).some(x=>{const o=JSON.parse(x.payload).proposal;return o.instId===pos.instId&&o.side==='sell';});
  if(pending){ok=false;continue;}
  const m=items.find(m=>m.instId===pos.instId);
  try{
   if(!m?.tick)throw new Error('Tick assente');
   const qty=floorStep(dec(pos.qty),dec(m.step)),entry=div(dec(pos.cost),dec(pos.qty));
   const trigger=floorStep(entry-bps(entry,pos.stopBps),dec(m.tick));
   if(qty<dec(m.min)||trigger<=0n)throw new Error('Stop sotto minimo');
   const r:Stop={id:'S'+randomUUID().replaceAll('-','').slice(0,30),instId:pos.instId,opened:pos.opened,qty:fmt(qty),trigger:fmt(trigger),state:'unknown'};
   s.put(key(r.id),r); // Intent durable BEFORE transmission; recovery queries this exact client ID.
   const response=(await api.stop({instId:r.instId,tdMode:'cash',side:'sell',ordType:'conditional',sz:r.qty,slTriggerPx:r.trigger,slOrdPx:'-1',algoClOrdId:r.id}))[0];
   if(!response||response.sCode!=='0')throw new Error('Stop rifiutato');
   r.algoId=response.algoId;s.put(key(r.id),r);
   if(await inspect(s,api,c,p,r,now)==='settled')exited=true;
  }catch{ok=false;messages.push(pos.instId+': protezione exchange non confermata; nuovi ordini sospesi');}
 }
 s.put('stopHealth',{at:now,ok,exited});return {ok,exited};
}

export async function cancelForExit(s:Store,api:OKX,c:Config,p:Portfolio,instId:string,now:number){
 for(const r of saved(s).filter(r=>r.instId===instId&&!['settled','canceled'].includes(r.state))){
  const state=await inspect(s,api,c,p,r,now);
  if(state==='settled')return false;
  if(state==='live'){
   // Cancellation acknowledgement is not proof: re-read state to resolve a trigger/cancel race.
   await api.cancelStop(instId,r.algoId!);
   if(await inspect(s,api,c,p,r,now)!=='canceled')return false;
  }
 }
 return !!p.positions[instId];
}
