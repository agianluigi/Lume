import {resolve,join} from 'node:path';
import {Store} from '../store';
import {acquire} from '../lease';
import {readInput} from './input';
import {callCodex} from './codex';
import {analyzeOnce,LIMITS} from './service';
const root=resolve(import.meta.dir,'../..'),args=process.argv.slice(2),mode=args.includes('--paper')?'paper':'live';
const store=new Store(join(root,'state','ai-'+mode,'agent.sqlite'));
async function main(){
 if(args.includes('--stop')){store.put('stop',true);console.log('Arresto del solo analista IA richiesto.');return;}
 const release=acquire(store,'workerLease');
 store.put('stop',false);
 // A job persisted before an interruption is never automatically resubmitted.
 if(store.get<any>('current')?.status==='analyzing')store.put('current',{status:'interrupted',at:Date.now(),error:'previous_worker_terminated'});
 try{do{
  store.put('runtime',{status:'running',pid:process.pid,heartbeat:Date.now(),mode:'analyst'});
  try{const input=readInput(join(root,'state',mode,'agent.sqlite'));
   const heartbeat=setInterval(()=>store.put('runtime',{status:'running',pid:process.pid,heartbeat:Date.now(),mode:'analyst'}),15000);
   try{const result=await analyzeOnce(store,input,(payload,key)=>callCodex(payload,join(root,'work','ai-jobs',mode,key),LIMITS.timeoutMs));console.log(JSON.stringify({at:new Date().toISOString(),status:result.status}));}finally{clearInterval(heartbeat);}
  }catch(e:any){store.put('current',{status:'unavailable',at:Date.now(),error:['stale_input','no_valid_assets'].includes(e.message)?e.message:'source_unavailable'});}
  if(!args.includes('--schedule')||store.get('stop'))break;
  await Bun.sleep(30000);
 }while(!store.get('stop'));}finally{store.put('runtime',{status:'stopped',pid:process.pid,heartbeat:Date.now(),mode:'analyst'});release();}
}
main().catch(()=>{console.error('Analista IA non avviato: controllare istanza e archivio.');process.exitCode=1;}).finally(()=>store.close());
