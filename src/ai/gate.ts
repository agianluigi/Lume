import {Database} from 'bun:sqlite';
import {resolve} from 'node:path';
import {Store} from '../store';
import {buildInput} from './input';
import {validateAnswer} from './contract';
import type {Config,Portfolio,Proposal} from '../types';

// No model call on the execution path. Errors deny entries, never protective exits.
export function filterEntries(store:Store,c:Config,p:Portfolio,orders:Proposal[],now:number,messages:string[],root=process.cwd()):Proposal[]{
 if(store.get('aiPolicy')!=='confirm-entry-v1')return orders;
 let record:any,approved=new Set<string>(),error='unavailable';
 try{
  const db=new Database(resolve(root,'state','ai-'+c.mode,'agent.sqlite'),{readonly:true});
  try{record=JSON.parse((db.query("SELECT value FROM kv WHERE key='latest'").get() as any)?.value??'null');}finally{db.close();}
  if(record?.status!=='completed'||!record.input||record.inputId!==record.input.inputId||record.expiresAt!==record.input.expiresAt)throw new Error('invalid_record');
  const current=buildInput(store.get('marketSnapshot'),store.get('decisionSnapshot'),p,now);
  if(current.key!==record.input.key||current.style!==c.style)throw new Error('context_changed');
  const answer=validateAnswer(record.answer,record.input,now);
  for(const a of answer.assets)if(a.action==='BUY')approved.add(a.instId);
  error='not_confirmed';
 }catch{approved.clear();error='unavailable_expired_or_changed';}
 const decisions=orders.filter(o=>o.side==='buy').map(o=>({instId:o.instId,allowed:approved.has(o.instId),reason:approved.has(o.instId)?'confirmed':error}));
 store.put('aiGate',{at:now,policy:'confirm-entry-v1',inputId:record?.inputId??null,valid:error==='not_confirmed',decisions});
 return orders.filter(o=>{
  if(o.side==='sell')return true;
  if(!approved.has(o.instId)){messages.push(o.instId+': ingresso bloccato dal filtro IA — '+error);return false;}
  o.reason+='; conferma IA '+record.inputId;
  return true;
 });
}
