import {Database} from 'bun:sqlite';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {rome} from '../src/calendar';
export function aiData(root:string,mode:string){
 try{return readAI(root,mode);}catch{return {mode:'shadow',available:true,current:{status:'unavailable',error:'ai_archive_unavailable'},runtime:null,latest:null,attemptsToday:null,maxAttempts:24};}
}
function readAI(root:string,mode:string){
 const file=join(root,'state','ai-'+mode,'agent.sqlite');if(!existsSync(file))return {mode:'shadow',available:false};
 const db=new Database(file,{readonly:true});
 try{return db.transaction(()=>{const get=(k:string)=>JSON.parse((db.query('SELECT value FROM kv WHERE key=?').get(k) as any)?.value??'null');
 const runtime=get('runtime'),current=get('current'),latest=get('latest');
 return {mode:'shadow',available:true,runtime:runtime?{status:runtime.status,heartbeat:runtime.heartbeat}:null,current:current?{status:current.status,at:current.at,error:current.error??null}:null,attemptsToday:get('attempts:'+rome(Date.now()).date)??0,maxAttempts:24,latest:latest?{style:latest.input?.style??null,at:latest.at,asOf:latest.asOf,expiresAt:latest.expiresAt,summary:latest.answer.summary,assets:latest.answer.assets.map((a:any)=>({instId:a.instId,action:a.action,regime:a.regime,reason:a.reason,invalidation:a.invalidation,risks:a.risks,evidenceIds:a.evidenceIds})),comparisons:latest.comparisons,usage:latest.usage,model:latest.model}:null};
 }).deferred();}finally{db.close();}
}
