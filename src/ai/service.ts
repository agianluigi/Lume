import {Store} from '../store';
import {rome} from '../calendar';
import {validateAnswer} from './contract';
export const LIMITS={dailyAttempts:24,minIntervalMs:1800000,timeoutMs:120000};
export async function analyzeOnce(store:Store,input:any,call:(input:any,key:string)=>Promise<any>,now=Date.now()){
 if(now>input.expiresAt)throw new Error('expired');
 const key='job:'+input.key;
 const previous=store.get<any>(key);
 // A completed explanation expires even if a 4H candle has not changed.
 // Refresh it under the same cost/cooldown caps; never replay interrupted jobs.
 if(previous&&!(previous.status==='completed'&&previous.expiresAt<now))return {status:'already_processed'};
 const day='attempts:'+rome(now).date,last=store.get<number>('lastAttempt')??0;
 if((store.get<number>(day)??0)>=LIMITS.dailyAttempts)return {status:'daily_limit'};
 if(now-last<LIMITS.minIntervalMs)return {status:'cooldown'};
 store.atomic(()=>{store.put(key,{status:'running',at:now,inputId:input.inputId});store.put(day,(store.get<number>(day)??0)+1);store.put('lastAttempt',now);store.put('current',{status:'analyzing',at:now,inputId:input.inputId});store.event('ai_input',input);});
 try{
  const result=await call(input,input.key);const answer=validateAnswer(result.answer,input);
  const record={status:'completed',mode:'analyst',at:Date.now(),asOf:input.asOf,expiresAt:input.expiresAt,inputId:input.inputId,input,answer,usage:result.usage,provider:result.provider,model:result.model,comparisons:answer.assets.map((a:any)=>{const source=input.assets.find((x:any)=>x.instId===a.instId);return {instId:a.instId,ai:a.action,rules:source.baseline,applicableRule:source.baseline==='SELL'&&!source.hasBotPosition?'HOLD':source.baseline};})};
  store.atomic(()=>{store.put(key,record);store.put('latest',record);store.put('current',{status:'waiting',at:Date.now()});store.event('ai_result',record);});return record;
 }catch(e:any){const allowed=['expired','invalid_schema','sell_without_position','timeout','output_limit','cli_unavailable','cli_failed','cli_quota','cli_auth','cli_arguments','cli_network','invalid_json','unexpected_tool'];const error=allowed.includes(e.message)?e.message:'analysis_failed';const record={status:'failed',mode:'analyst',at:Date.now(),inputId:input.inputId,error};store.atomic(()=>{store.put(key,record);store.put('current',record);store.event('ai_failure',record);});return record;}
}
