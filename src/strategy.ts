import { dec, fmt, div, floorStep, bps } from './money';
import type { Config, Market, Portfolio, Proposal } from './types';
import { protectiveExits } from './protection';
import {evaluate} from './decision-model';
import {entryConfirmation} from './multi-timeframe';
export function proposals(c:Config, items:Market[], p:Portfolio, now:number): Proposal[] {
  const out:Proposal[]=protectiveExits(items,p,now);
  for (const m of items) {
    const position=p.positions[m.instId];
    if (position) {
      if(position.decisionProfile && (position.style===c.style || m.exitCandles) && !out.some(o=>o.instId===m.instId)){
        const exitMarket=position.style===c.style?m:{...m,candles:m.exitCandles!,barMs:m.exitBarMs!};
        const d=evaluate(exitMarket,position.decisionProfile,now);
        if(d.decision==='SELL')out.push({instId:m.instId,side:'sell',qty:position.qty,reason:d.reason,signal:`pattern-exit:${m.instId}:${position.opened}:${m.candles.at(-1)!.ts}`});
      }
      continue;
    }
    if(c.style==='daily'&&c.dailyMultiFrame&&!entryConfirmation(m,now).allowed)continue;
    if (!c.risk || m.candles.length<50) continue;
    const last=m.candles.at(-1)!;
    if (now-last.ts > m.barMs*2.5 || last.ts+m.barMs > now) continue;
    const values=m.candles.map(x=>Number(x.close));
    if (values.some(x=>!Number.isFinite(x)||x<=0)) continue;
    const avg=(n:number)=>values.slice(-n).reduce((a,b)=>a+b,0)/n;
    // Baseline hypothesis, not a validated profitable strategy.
    const decision=c.decisionProfile?evaluate(m,c.decisionProfile,now):null;
    if (decision?decision.decision==='BUY':values.at(-1)! > avg(20) && avg(20)>avg(50) && values.at(-1)!>values.at(-5)!) {
      const worst=dec(m.ask)+bps(dec(m.ask),c.slippageBps);
      const qty=floorStep(div(dec(c.risk.orderEUR),worst+bps(worst,c.feeBps)),dec(m.step));
      out.push({instId:m.instId,side:'buy',qty:fmt(qty),reason:decision?.reason??'Baseline: prezzo > media 20 > media 50 e momentum positivo',signal:`entry:${c.style}:${m.instId}:${last.ts}`});
    }
  }
  return out;
}
