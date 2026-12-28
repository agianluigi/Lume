import { dec,fmt,mul,bps } from './money';
import type { Config, Market, Portfolio, Proposal } from './types';
export function initial(c:Config):Portfolio { return {cash:c.risk?.budget??c.initialCash,initial:c.risk?.budget??c.initialCash,positions:{},fees:'0',realized:'0'}; }
export function fill(p:Portfolio,c:Config,o:Proposal,price:string,qty:string,feeQuote:string,now:number,feeBase='0') {
  const q=dec(qty), gross=mul(q,dec(price)), fee=dec(feeQuote), base=dec(feeBase);
  if(q<=0n) return;
  if(o.side==='buy') {
    if(!c.risk) throw new Error('Piano di rischio assente');
    const prev=p.positions[o.instId];
    p.cash=fmt(dec(p.cash)-gross-fee);
    p.positions[o.instId]={instId:o.instId,qty:fmt(dec(prev?.qty??'0')+q-base),cost:fmt(dec(prev?.cost??'0')+gross+fee),opened:prev?.opened??now,style:prev?.style??c.style,stopBps:prev?.stopBps??c.risk.stopBps,takeProfitBps:prev?.takeProfitBps??c.risk.takeProfitBps,maxHoldHours:prev?.maxHoldHours??(c.style==='daily'?c.risk.maxHoldHours:2160)};
    const profile=prev?prev.decisionProfile:c.decisionProfile;
    if(profile)p.positions[o.instId].decisionProfile=structuredClone(profile);
  } else {
    const pos=p.positions[o.instId];
    if(!pos || q+base>dec(pos.qty)) throw new Error('Saldo posizione incongruente');
    const removed=dec(pos.cost)*(q+base)/dec(pos.qty);
    p.cash=fmt(dec(p.cash)+gross-fee); p.realized=fmt(dec(p.realized)+gross-fee-removed);
    pos.qty=fmt(dec(pos.qty)-q-base); pos.cost=fmt(dec(pos.cost)-removed);
    if(dec(pos.qty)===0n) delete p.positions[o.instId];
  }
  p.fees=fmt(dec(p.fees)+fee+mul(base,dec(price)));
  if(dec(p.cash)<0n) throw new Error('Contabilità negativa: riconciliazione necessaria');
}
export function paperFill(p:Portfolio,c:Config,o:Proposal,m:Market,now:number) {
  const raw=dec(o.side==='buy'?m.ask:m.bid);
  const price=raw+(o.side==='buy'?1n:-1n)*bps(raw,c.slippageBps);
  const fee=bps(mul(dec(o.qty),price),c.feeBps);
  fill(p,c,o,fmt(price),o.qty,fmt(fee),now);
  return {price:fmt(price),qty:o.qty,fee:fmt(fee),assumption:'Eseguito simulato completo: nessuna modellazione della coda del book'};
}
