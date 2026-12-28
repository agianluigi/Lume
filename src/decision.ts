import { dec } from './money';
import { protectiveExits } from './protection';
import type { Market,Portfolio,Proposal } from './types';
export function checkedDecisions(compute:()=>unknown,items:Market[],p:Portfolio,now:number,messages:string[]):Proposal[]{
  const protective=protectiveExits(items,p,now);
  try{
    const candidates=compute();
    if(!Array.isArray(candidates))throw new Error('schema');
    for(const o of candidates){
      if(!o||typeof o!=='object'||!['buy','sell'].includes(o.side)||
        ['instId','qty','reason','signal'].some(k=>typeof o[k]!=='string'||o[k].trim()==='')||dec(o.qty)<=0n)throw new Error('schema');
    }
    return [...protective,...candidates.filter(o=>!protective.some(x=>x.instId===o.instId))];
  }catch{
    messages.push('Decisore non valido: proposte discrezionali rifiutate; protezioni valutate indipendentemente.');
    return protective;
  }
}
