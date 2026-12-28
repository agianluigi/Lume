import {Database} from 'bun:sqlite';
import {createHash} from 'node:crypto';
import {PROMPT_VERSION} from './contract';
const hash=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function buildInput(snapshot:any,decisions:any,portfolio:any,now=Date.now()){
 const received=Date.parse(snapshot?.receivedAt);
 if(!Number.isFinite(received)||now-received>120000||received>now+5000||!Number.isFinite(decisions?.at)||Math.abs(decisions.at-received)>15000)throw new Error('stale_input');
 const assets=(snapshot.items??[]).flatMap((m:any)=>{
  const d=decisions.assets?.find((x:any)=>x.instId===m.instId);
  if(!d?.ready||!['BTC','ETH','SOL','BNB','DOGE'].includes(m.asset)||m.instId!==m.asset+'-EUR')return [];
  const candles=m.candles.filter((x:any)=>x.ts+m.barMs<=received).slice(-60).map((x:any)=>({ts:x.ts,open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close),volume:Number(x.volume)}));
  if(candles.length<50||candles.some((x:any)=>Object.values(x).some(v=>typeof v!=='number'||!Number.isFinite(v)))||received-candles.at(-1).ts>2.5*m.barMs)return [];
  const evidence:any[]=[{id:'ohlcv',kind:'closed_candles',value:candles},{id:'rule_score',kind:'rule_score',value:{buy:d.buy,sell:d.sell,decision:d.decision,weights:d.profile.weights}}];
  if(d.entryConfirmation){
   evidence.push({id:'entry_confirmation',kind:'multi_timeframe_filter',value:d.entryConfirmation});
   for(const [name,barMs] of [['context',14400000],['timing',900000]] as const){
    const rows=(m.entryFrames?.[name]??[]).filter((x:any)=>x.ts+barMs<=received).slice(-60).map((x:any)=>({ts:x.ts,open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close),volume:Number(x.volume)}));
    evidence.push({id:'ohlcv_'+name,kind:'closed_candles',value:{barMs,candles:rows}});
   }
  }
  for(const f of d.contributions)evidence.push({id:'feature_'+f.key,kind:'feature',value:{signal:f.signal,buy:f.buy,sell:f.sell}});
  const patterns=d.scan.found.filter((p:any)=>p.active||p.knownAt>=received-3*m.barMs).slice(0,12);
  patterns.forEach((p:any,i:number)=>evidence.push({id:'pattern_'+i,kind:'pattern',value:{name:p.name,status:p.status,direction:p.direction,trigger:p.trigger,invalidation:p.invalidation,active:p.active,knownAt:p.knownAt,confirmedAt:p.confirmedAt}}));
  return [{instId:m.instId,barMs:m.barMs,barEnd:candles.at(-1).ts+m.barMs,confirmationExpiresAt:d.entryConfirmation?Math.min(d.entryConfirmation.context.barEnd+14400000,d.entryConfirmation.timing.barEnd+900000):null,hasBotPosition:!!portfolio?.positions?.[m.instId],baseline:d.decision,profileVersion:d.profile.version,buyThreshold:d.profile.buyThreshold,sellThreshold:d.profile.sellThreshold,evidence}];
 });
 if(!assets.length)throw new Error('no_valid_assets');
 const key=hash({version:PROMPT_VERSION,style:decisions.style,assets:assets.map((a:any)=>({instId:a.instId,barEnd:a.barEnd,hasBotPosition:a.hasBotPosition,profileVersion:a.profileVersion,buyThreshold:a.buyThreshold,sellThreshold:a.sellThreshold,evidence:a.evidence}))});
 const body={version:PROMPT_VERSION,asOf:received,expiresAt:Math.min(received+900000,...assets.map((a:any)=>Math.min(a.barEnd+a.barMs,a.confirmationExpiresAt??Infinity))),style:decisions.style,missingSources:['social','news','orderbook_history'],assets};
 return {inputId:hash(body),key,...body};
}
export function readInput(file:string,now=Date.now()){
 const db=new Database(file,{readonly:true});
 try{return db.transaction(()=>{const get=(k:string)=>JSON.parse((db.query('SELECT value FROM kv WHERE key=?').get(k) as any)?.value??'null');return buildInput(get('marketSnapshot'),get('decisionSnapshot'),get('portfolio'),now);}).deferred();}finally{db.close();}
}
