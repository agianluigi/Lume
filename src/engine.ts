import { createHash } from 'node:crypto';
import { Store } from './store';
import { initial,paperFill } from './ledger';
import { proposals } from './strategy';
import { equity,rejection } from './risk';
import { fmt,dec } from './money';
import { rome } from './calendar';
import { checkedDecisions } from './decision';
import { filterEntries } from './ai/gate';
import type { Config, Market, Portfolio, Proposal, Result } from './types';
export const orderId=(signal:string)=>'C'+createHash('sha256').update(signal).digest('hex').slice(0,30);
export function simulate(store:Store,c:Config,items:Market[],runId:string,now:number,warnings:string[]=[],override?:Proposal[],crash?:()=>void):Result {
  if(!['paper','fake'].includes(c.mode)) throw new Error('Simulatore non utilizzabile su conto esterno');
  return store.atomic(()=>{
    const existing=store.db.query('SELECT result FROM runs WHERE id=?').get(runId) as any;
    if(existing) return JSON.parse(existing.result);
    const p=store.get<Portfolio>('portfolio')??initial(c);
    const messages=[...warnings], orders:unknown[]=[];
    const day=rome(now).date;
    let buys=store.get<number>('buys:'+day)??0;
    try {if(c.risk && dec(p.initial)-equity(p,items)>=dec(c.risk.maxLossEUR)) store.put('halted',true);}catch{}
    const options=filterEntries(store,c,p,checkedDecisions(()=>override??proposals(c,items,p,now),items,p,now,messages),now,messages);
    if(store.get('executionPolicy')==='assisted')messages.push('Mode assistito: proposte soltanto; nessun ordine automatico.');
    for(const o of store.get('executionPolicy')==='assisted'?[]:options) {
      if(o.side==='buy'&&store.get('paused')) {messages.push(o.instId+': nuovi ingressi in pausa');continue;}
      if(o.side==='buy'&&store.get('halted')) {messages.push(o.instId+': blocco persistente per perdita massima');continue;}
      if(runId.endsWith('T08:00') && o.side==='buy') {messages.push(o.instId+': briefing senza ingressi');continue;}
      const consumed=store.db.query('SELECT id FROM orders WHERE signal=?').get(o.signal);
      if(consumed) {messages.push(o.instId+': segnale già eseguito');continue;}
      const reason=rejection(c,p,items,o,now,buys);
      if(reason) {messages.push(o.instId+': rifiutato — '+reason);continue;}
      const id=orderId(c.mode+o.signal);
      const execution=paperFill(p,c,o,items.find(m=>m.instId===o.instId)!,now);
      const record={id,...o,...execution};
      store.db.query('INSERT INTO orders VALUES (?,?,?,?)').run(id,o.signal,JSON.stringify(record),'filled');
      crash?.();
      if(o.side==='buy') buys++;
      orders.push(record);
    }
    if(!c.risk) messages.push('Nuovi ingressi bloccati: configurare il rischio.');
    let value:string;
    try {value=fmt(equity(p,items));} catch {value='non disponibile';messages.push('Valutazione incompleta: prezzi mancanti.');}
    const result:Result={runId,mode:c.mode,style:c.style,at:new Date(now).toISOString(),messages,orders,portfolio:p,equity:value,status:'completed'};
    store.put('portfolio',p);store.put('buys:'+day,buys);store.put('baton',result);
    store.db.query('INSERT INTO runs VALUES (?,?)').run(runId,JSON.stringify(result));
    return result;
  });
}
