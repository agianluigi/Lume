import { Store } from './store';
import { OKX } from './okx';
import { acquire } from './lease';
import { initial,fill } from './ledger';
import { proposals } from './strategy';
import { rejection,equity } from './risk';
import { orderId } from './engine';
import { bps,dec,fmt,floorStep,mul } from './money';
import { rome } from './calendar';
import { conservativeFeeBps } from './fees';
import { checkedDecisions } from './decision';
import { filterEntries } from './ai/gate';
import {syncStops,cancelForExit} from './exchange-stops';
import type { Config,Market,Portfolio,Proposal,Result } from './types';
export async function external(store:Store,c:Config,items:Market[],runId:string,now:number,execute:boolean):Promise<Result> {
  const release=acquire(store);
  try {
    const api=new OKX(c), messages:string[]=[], orders:any[]=[];
    const identity=store.get<string>('accountIdentity');
    if(identity && identity!==api.identity) throw new Error('Chiave/account cambiato: usare un archivio separato e riconciliare');
    store.put('accountIdentity',api.identity);
    const [accounts,balances,open]=await Promise.all([api.account(),api.balance(),api.openOrders()]);
    if(!accounts[0]?.uid) throw new Error('Account non verificabile');
    // Both Spot and Futures account modes support SPOT orders with tdMode=cash.
    // Multi-currency/portfolio modes require margin semantics and remain unsupported.
    if(!['1','2'].includes(accounts[0].acctLv)) throw new Error('Modalità conto OKX non compatibile con trading spot cash; richiesto livello 1 o 2');
    const details=balances[0]?.details;
    if(!Array.isArray(details)) throw new Error('Saldi non validi');
    let p=store.get<Portfolio>('portfolio')??initial(c);
    let unresolved=false;
    const reconcile=async()=>{
    const pending=store.db.query("SELECT * FROM orders WHERE status IN ('prepared','unknown','accepted')").all() as any[];
    for(const row of pending) {
      const data=JSON.parse(row.payload), o=data.proposal as Proposal;
      try {
        const answer=(await api.order(o.instId,row.id))[0];
        if(!answer || !['filled','canceled'].includes(answer.state)) {unresolved=true;continue;}
        store.atomic(()=>{
          const current=store.db.query('SELECT status FROM orders WHERE id=?').get(row.id) as any;
          if(!['prepared','unknown','accepted'].includes(current.status)) return;
          const q=dec(answer.accFillSz||'0');
          if(q>0n) {
            const rawFee=dec(answer.fee||'0'), asset=o.instId.split('-')[0];
            if(answer.feeCcy!=='EUR' && answer.feeCcy!==asset && rawFee!==0n) throw new Error('Commissione in valuta non supportata: riconciliazione manuale');
            fill(p,data.config,o,answer.avgPx,fmt(q),answer.feeCcy==='EUR'?fmt(-rawFee):'0',data.created,answer.feeCcy===asset?fmt(-rawFee):'0');
            if(o.side==='buy') {const key='buys:'+rome(data.created).date;store.put(key,(store.get<number>(key)??0)+1);}
          }
          store.put('portfolio',p);
          store.db.query('UPDATE orders SET status=?, payload=? WHERE id=?').run(answer.state,JSON.stringify({...data,execution:answer}),row.id);
        });
        messages.push(row.id+': riconciliato '+answer.state);
      } catch {unresolved=true;messages.push(row.id+': esito non verificabile; nessun reinvio');p=store.get<Portfolio>('portfolio')??initial(c);}
    }
    };
    await reconcile();
    const protection=await syncStops(store,api,c,p,items,Date.now(),messages,execute);
    if(!protection.ok)unresolved=true;
    const existing=store.db.query('SELECT result FROM runs WHERE id=?').get(runId) as any;
    const completed=!!existing;
    const ownIds=new Set((store.db.query('SELECT id FROM orders').all() as any[]).map(x=>x.id));
    if(open.some((x:any)=>!ownIds.has(x.clOrdId))) {unresolved=true;messages.push('Ordini spot esterni al bot aperti: operatività sospesa');}
    for(const pos of Object.values(p.positions)) {
      const actual=details.find((x:any)=>x.ccy===pos.instId.split('-')[0]);
      if(dec(actual?.cashBal||'0')<dec(pos.qty)) {unresolved=true;messages.push('Saldo modificato esternamente: '+pos.instId);}
    }
    if(!execute) messages.push('ANTEPRIMA: invio ordini disabilitato.');
    if(completed) messages.push('Slot già eseguito: nessun nuovo ordine.');
    let feesVerified=true;
    if(c.mode==='live') {
      try {c={...c,feeBps:Math.max(c.feeBps,await conservativeFeeBps(api,items))};store.put('verifiedFeeBps',c.feeBps);}
      catch {feesVerified=false;messages.push('Commissioni non verificabili: nuovi ingressi sospesi.');}
    }
    try {if(c.risk && dec(p.initial)-equity(p,items)>=dec(c.risk.maxLossEUR)) store.put('halted',true);}catch{}
    if(!unresolved && !completed && !protection.exited) {
      const proposed=filterEntries(store,c,p,checkedDecisions(()=>proposals(c,items,p,now),items,p,now,messages),Date.now(),messages);
      if(store.get('executionPolicy')==='assisted')messages.push('Mode assistito: proposte soltanto; conferma manuale su OKX richiesta.');
      for(const o of store.get('executionPolicy')==='assisted'?[]:proposed) {
        if(o.side==='buy'&&(!feesVerified||store.get('paused'))) {messages.push(o.instId+': nuovi ingressi sospesi');continue;}
        if(o.side==='buy'&&store.get('halted')) {messages.push(o.instId+': blocco persistente per perdita massima');continue;}
        if(o.side==='sell') o.signal+=':attempt:'+runId;
        const m=items.find(x=>x.instId===o.instId);
        if(!m){messages.push(o.instId+': strumento rifiutato');continue;}
        o.qty=fmt(floorStep(dec(o.qty),dec(m.step)));
        if(runId.endsWith('T08:00') && o.side==='buy') continue;
        const reason=rejection(c,p,items,o,Date.now(),store.get<number>('buys:'+rome(now).date)??0);
        if(reason) {messages.push(o.instId+': rifiutato — '+reason);continue;}
        if(store.db.query('SELECT id FROM orders WHERE signal=?').get(o.signal)) continue;
        const available=details.find((x:any)=>x.ccy===(o.side==='buy'?'EUR':m.asset));
        const slipped=mul(dec(o.qty),dec(m.ask)+bps(dec(m.ask),c.slippageBps));
        const required=o.side==='buy'?slipped+bps(slipped,c.feeBps):dec(o.qty);
        if(dec(available?.availBal||'0')<required) {messages.push(o.instId+': saldo OKX disponibile insufficiente');continue;}
        if(!m.tick) throw new Error('Tick di prezzo non disponibile');
        const raw=dec(o.side==='buy'?m.ask:m.bid);
        const px=floorStep(raw+(o.side==='buy'?1n:-1n)*bps(raw,c.slippageBps),dec(m.tick));
        const id=orderId(c.mode+api.identity+o.signal);
        const body={instId:o.instId,tdMode:'cash',clOrdId:id,side:o.side,ordType:'ioc',sz:o.qty,px:fmt(px)};
        if(!execute){orders.push({id,proposal:o,request:body,status:'preview'});continue;}
        if(o.side==='sell'){
          try{if(!await cancelForExit(store,api,c,p,o.instId,Date.now())){messages.push(o.instId+': stop gia eseguito; vendita locale annullata');break;}}
          catch{unresolved=true;messages.push(o.instId+': cancellazione stop non verificabile; vendita sospesa');break;}
        }
        const payload=JSON.stringify({proposal:o,request:body,config:c,created:now});
        store.db.query('INSERT INTO orders VALUES (?,?,?,?)').run(id,o.signal,payload,'prepared');
        orders.push({id,proposal:o,request:body,status:'prepared'});
        try {
          const response=(await api.place(body))[0];
          if(!response) throw new Error('Risposta ordine assente');
          const status=response.sCode==='0'?'accepted':'rejected';
          store.db.query('UPDATE orders SET status=? WHERE id=?').run(status,id);
          orders.at(-1).status=status;
          messages.push(id+': '+status+'; eseguito da verificare al prossimo ciclo');
        } catch {store.db.query('UPDATE orders SET status=? WHERE id=?').run('unknown',id);messages.push(id+': esito incerto, nessun reinvio');}
        await reconcile();
        const protectedNow=await syncStops(store,api,c,p,items,Date.now(),messages,execute);
        if(!protectedNow.ok)unresolved=true;
        // One outstanding intent at a time; reserves cannot be accidentally reused.
        break;
      }
    }
    let value='non disponibile';try {value=fmt(equity(p,items));}catch{}
    const result:Result={runId,mode:c.mode,style:c.style,at:new Date(now).toISOString(),messages,orders,portfolio:p,equity:value,status:unresolved?'reconciliation_required':execute?'completed':'preview'};
    store.atomic(()=>{
      store.put('portfolio',p);store.put('baton',result);
      if(execute&&!completed&&!unresolved) store.db.query('INSERT INTO runs VALUES (?,?)').run(runId,JSON.stringify(result));
    });
    return result;
  } finally {release();}
}
