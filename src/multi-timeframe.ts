import {evaluate,DEFAULT_PROFILE} from './decision-model';
import type {Market} from './types';
export function entryConfirmation(m:Market,now:number){
 const inspect=(candles:Market['candles']|undefined,barMs:number)=>{
  const closed=(candles??[]).filter(c=>c.ts+barMs<=now);
  const view={...m,candles:closed,barMs};
  const d=evaluate(view,DEFAULT_PROFILE,now),end=(closed.at(-1)?.ts??0)+barMs;
  return {d,closed,end,ready:d.ready&&now-end<=barMs+120000};
 };
 const context=inspect(m.entryFrames?.context,14400000),timing=inspect(m.entryFrames?.timing,900000);
 const trend=context.d.contributions.find(f=>f.key==='trend')?.signal??0;
 const candles=timing.closed,last=candles.at(-1),previous=candles.at(-2);
 const breakout=!!last&&!!previous&&Number(last.close)>Number(previous.high);
 const active=timing.d.scan.found.filter(p=>p.active);
 const bullish=active.some(p=>p.direction==='bullish'),bearish=active.some(p=>p.direction==='bearish');
 const momentum=timing.d.contributions.find(f=>f.key==='momentum')?.signal??0;
 const allowed=context.ready&&timing.ready&&trend!==-1&&momentum>0&&!bearish&&(breakout||bullish);
 const reason=!context.ready||!timing.ready?'Dati 4H/15m mancanti, vecchi o non validi':trend===-1?'Trend 4H ribassista':bearish?'Pattern 15m ribassista attivo':momentum<=0?'Momentum 15m non positivo':!breakout&&!bullish?'Attesa rottura o pattern rialzista confermato su 15m':'Contesto 4H compatibile e ingresso 15m confermato';
 return {version:'daily-mtf-v1',allowed,reason,context:{barMs:14400000,ready:context.ready,trend,barEnd:context.end},timing:{barMs:900000,ready:timing.ready,breakout,bullish,bearish,momentum,barEnd:timing.end}};
}
