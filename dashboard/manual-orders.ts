import {Store} from '../src/store';
import {dec,fmt,mul,div,floorStep,bps} from '../src/money';
import {rome} from '../src/calendar';
export type Ticket={asset:string;quote:string;product:string;style:string;side:string;kind:string;amount:string;quantity:string;entry:string;stop:string;target:string};
export type Deps={identity:string;context:(t:Ticket)=>Promise<any>;place:(body:any)=>Promise<any[]>;order:(inst:string,id:string)=>Promise<any[]>;stop:(id:string)=>Promise<any[]>};
const positive=(v:unknown)=>{if(typeof v!=='string'||v.length>40)throw Error('Numero non valido');const n=dec(v);if(n<=0n)throw Error('Importo o quantità non positivo');return n;};
const assert=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg);};
const rows=(s:Store)=>s.get<any[]>('manualOrders')??[];
const save=(s:Store,r:any)=>{const all=rows(s),i=all.findIndex(x=>x.id===r.id);if(i<0)all.push(r);else all[i]=r;s.put('manualOrders',all);};
export function validateTicket(t:Ticket,d:any){
 assert(t&&['BTC','ETH','SOL','BNB','DOGE'].includes(t.asset)&&['EUR','USDC'].includes(t.quote),'Coppia non ammessa');
 assert(t.product==='spot'&&['daily','selective'].includes(t.style)&&['buy','sell'].includes(t.side)&&['limit','bracket'].includes(t.kind),'Invio diretto disponibile solo per spot limite immediato / stop e obiettivo');
 assert(!(t.side==='sell'&&t.asset==='BTC'),'I BTC personali sono esclusi dalla vendita');
 assert(t.side!=='sell'||t.kind==='limit','Per vendere usa limite immediato; le protezioni esistenti vanno gestite su OKX');
 assert(d.market.instId===t.asset+'-'+t.quote&&d.product==='spot','Strumento incoerente');
 assert(Math.abs(Date.now()-d.market.ts)<30000&&Date.now()-d.at<30000,'Dati scaduti: aggiorna il ticket');
 assert(d.health?.ok&&d.executionEnabled===false&&!d.paused&&!d.halted,'Monitor non disponibile, sospeso o esecuzione automatica attiva');
 assert(['1','2'].includes(d.acctLv),'Modalità conto non compatibile');
 assert(!d.openOrders.length,'Sono presenti ordini spot pendenti: gestiscili su OKX prima di inviare');
 assert(!d.algos.some((x:any)=>x.instId===d.market.instId),'Questa coppia ha protezioni o ordini condizionati: gestiscili su OKX prima di inviare');
 const px=positive(t.entry),step=positive(d.instrument.lotSz),tick=positive(d.instrument.tickSz),min=positive(d.instrument.minSz);
 assert(px%tick===0n,'Prezzo non multiplo del tick '+d.instrument.tickSz);
 const ask=positive(String(d.market.ask)),bid=positive(String(d.market.bid));
 assert(ask>=bid&&div(ask-bid,bid)<=dec(String(d.limits.maxSpreadBps))/10000n,'Spread superiore al limite');
 assert(px>=bps(bid,9900)&&px<=bps(ask,10100),'Prezzo limite distante oltre 1% dal mercato: aggiorna il ticket');
 const qty=t.side==='buy'?floorStep(div(positive(t.amount),px),step):positive(t.quantity);
 assert(qty>=min&&qty%step===0n,'Quantità sotto il minimo o non conforme al lotto');
 const notional=mul(qty,px),rate=t.quote==='EUR'?dec('1'):positive(String(d.usdcEUR));
 assert(Number.isFinite(d.feeBps)&&d.feeBps>=0&&d.feeBps<=1000,'Commissioni non verificate');
 const feeRate=dec(String(d.feeBps))/10000n,fee=mul(notional,feeRate)+1n,costEUR=mul(notional+fee,rate)+1n;
 const available=positiveOrZero(d.wallet.find((w:any)=>w.ccy===(t.side==='buy'?t.quote:t.asset))?.available??'0');
 assert(t.side==='buy'?notional+fee<=available:qty<=available,'Saldo disponibile insufficiente');
 assert(costEUR<=positive(String(d.limits.orderEUR)),'Limite per ordine superato, commissioni comprese');
 let stop:string|undefined,target:string|undefined;
 if(t.side==='buy'){
  const sl=positive(t.stop),tp=positive(t.target);assert(sl<=dec('5')&&sl<=dec(String(d.limits.stopBps))/100n&&tp<=dec('100'),'Stop oltre il limite o obiettivo non valido');
  const raw=mul(px,dec('1')-sl/100n),slPx=((raw+tick-1n)/tick)*tick,tpPx=floorStep(mul(px,dec('1')+tp/100n),tick);
  assert(slPx>0n&&slPx<bid&&tpPx>ask,'Stop o obiettivo troppo vicini al mercato');stop=fmt(slPx);target=fmt(tpPx);
 }
 return {instId:d.market.instId,side:t.side,qty:fmt(qty),px:fmt(px),costEUR:fmt(costEUR),fee:fmt(fee),quote:t.quote,stop,target};
}
function positiveOrZero(v:any){const raw=String(v);assert(/^\d+(\.\d+)?$/.test(raw),'Saldo non valido');const [whole,fraction='']=raw.split('.');const n=dec(whole+(fraction?'.'+fraction.slice(0,12):''));assert(n>=0n,'Saldo non valido');return n;}
function guardLedger(s:Store,t:Ticket,plan:any,d:any){
 const all=rows(s).filter(r=>r.status!=='prepared');
 assert(!all.some(r=>['submitting','unknown','accepted','live','partially_filled','protection_unconfirmed','exit_triggered'].includes(r.status)),'Ordine precedente da verificare: usa Aggiorna esiti, senza ripetere l’invio');
 if(t.side==='sell')return;
 // Conservative accounting: reservations are not released by an unverified sale or remote stop.
 const buys=all.filter(r=>r.plan.side==='buy'&&!['rejected','canceled'].includes(r.status));
 const daily=buys.filter(r=>r.day===rome(Date.now()).date).length;
 assert(daily+(d.botBuysToday??0)<d.limits.maxBuysPerDay,'Numero massimo di ingressi giornalieri raggiunto');
 const total=buys.reduce((n,r)=>n+dec(r.plan.costEUR),0n)+dec(String(d.botExposure??0));
 const asset=buys.filter(r=>r.ticket.asset===t.asset).reduce((n,r)=>n+dec(r.plan.costEUR),0n)+dec(String(d.botAssetExposure??0));
 assert(total+dec(plan.costEUR)<=bps(dec(String(d.limits.budget)),d.limits.maxTotalBps),'Esposizione complessiva massima raggiunta');
 assert(asset+dec(plan.costEUR)<=bps(dec(String(d.limits.budget)),d.limits.maxAssetBps),'Esposizione massima per crypto raggiunta');
}
function identity(s:Store,d:Deps){const old=s.get('manualIdentity');assert(!old||old===d.identity,'Account cambiato: archivio ordini da riconciliare');s.put('manualIdentity',d.identity);}
export async function prepare(s:Store,d:Deps,t:Ticket){
 identity(s,d);const ctx=await d.context(t),plan=validateTicket(t,ctx);
 const id='om'+crypto.randomUUID().replaceAll('-','').slice(0,28),r={id,identity:d.identity,ticket:t,plan,status:'prepared',at:Date.now(),expiresAt:Date.now()+30000,day:rome(Date.now()).date};
 s.atomic(()=>{guardLedger(s,t,plan,ctx);save(s,r);});return publicOrder(r);
}
export async function confirm(s:Store,d:Deps,id:string){
 identity(s,d);let r=rows(s).find(x=>x.id===id);assert(r,'Riepilogo non trovato');
 if(r.status!=='prepared')return publicOrder(r);
 assert(r.expiresAt>Date.now(),'Riepilogo scaduto: prepara nuovamente');
 const ctx=await d.context(r.ticket),plan=validateTicket(r.ticket,ctx);
 assert(JSON.stringify(plan)===JSON.stringify(r.plan),'Costi o condizioni cambiati: prepara un nuovo riepilogo');
 const acquired=s.atomic(()=>{r=rows(s).find(x=>x.id===id);if(r.status!=='prepared')return false;assert(r.expiresAt>Date.now(),'Riepilogo scaduto');guardLedger(s,r.ticket,r.plan,ctx);r.status='submitting';save(s,r);s.event('manual_submit',{id,plan:r.plan});return true;});
 if(!acquired)return publicOrder(r);
 const body:any={instId:plan.instId,tdMode:'cash',clOrdId:id,side:plan.side,ordType:'fok',sz:plan.qty,px:plan.px};
 if(plan.side==='buy')body.attachAlgoOrds=[{attachAlgoClOrdId:'s'+id,slTriggerPx:plan.stop,slOrdPx:'-1',slTriggerPxType:'last',tpTriggerPx:plan.target,tpOrdPx:'-1',tpTriggerPxType:'last'}];
 try{const response=(await d.place(body))?.[0];assert(response&&typeof response.sCode==='string','Risposta OKX incompleta');r.status=response.sCode==='0'?'accepted':'rejected';r.exchangeCode=response.sCode;r.ordId=response.ordId??null;}
 catch{r.status='unknown';}
 s.atomic(()=>{save(s,r);s.event('manual_ack',{id,status:r.status,exchangeCode:r.exchangeCode});});
 return reconcileOne(s,d,r);
}
async function reconcileOne(s:Store,d:Deps,r:any){
 if(['prepared','rejected','canceled','filled'].includes(r.status))return publicOrder(r);
 try{const o=(await d.order(r.plan.instId,r.id))?.[0];
  assert(o&&o.clOrdId===r.id&&o.instId===r.plan.instId&&o.side===r.plan.side,'Ordine non riconciliato');
  assert(['filled','canceled','live','partially_filled'].includes(o.state),'Stato sconosciuto');
  r.ordId=o.ordId;r.filledQty=o.accFillSz;r.avgPx=o.avgPx;
  if(o.state==='canceled'&&positiveOrZero(o.accFillSz)>0n)r.status='protection_unconfirmed';
  else r.status=o.state;
  if(o.state==='filled'&&r.plan.side==='buy'){
   r.status='protection_unconfirmed';const a=(await d.stop('s'+r.id))?.[0];
   if(a?.algoClOrdId==='s'+r.id&&a.instId===r.plan.instId&&a.side==='sell'&&dec(a.slTriggerPx)===dec(r.plan.stop)&&dec(a.tpTriggerPx)===dec(r.plan.target)&&positiveOrZero(a.sz)>=bps(dec(r.plan.qty),9900))r.status=a.state==='live'?'protected':a.state==='effective'?'exit_triggered':'protection_unconfirmed';
  }
 }catch{/* Never resend after an ambiguous response or a process restart. */}
 s.atomic(()=>save(s,r));return publicOrder(r);
}
export async function reconcile(s:Store,d:Deps){identity(s,d);const result=[];for(const r of rows(s).filter(r=>r.status!=='prepared'))result.push(await reconcileOne(s,d,r));return result.reverse().slice(0,50);}
export function publicOrder(r:any){return {id:r.id,plan:r.plan,status:r.status,at:r.at,expiresAt:r.expiresAt,ordId:r.ordId,exchangeCode:r.exchangeCode,filledQty:r.filledQty,avgPx:r.avgPx};}
