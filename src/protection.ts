import type { Market,Portfolio,Proposal } from './types';
// Same configured exit rules as before, evaluated independently of the decision provider.
export function protectiveExits(items:Market[],p:Portfolio,now:number):Proposal[] {
  const out:Proposal[]=[];
  for(const m of items){
    const position=p.positions[m.instId];if(!position)continue;
    const entry=Number(position.cost)/Number(position.qty),price=Number(m.bid);
    let reason='';
    if(price<=entry*(1-position.stopBps/10000))reason='Invalidazione: stop configurato';
    else if(price>=entry*(1+position.takeProfitBps/10000))reason='Obiettivo di profitto configurato';
    else if(now-position.opened>=position.maxHoldHours*3600000)reason='Durata massima del piano raggiunta';
    if(reason)out.push({instId:m.instId,side:'sell',qty:position.qty,reason,signal:`exit:${m.instId}:${position.opened}`});
  }
  return out;
}
