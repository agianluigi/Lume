import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {OKX} from '../src/okx';
import {validate} from '../src/config';
import {analyses} from '../src/analysis';
import {DEFAULT_PROFILE,evaluate} from '../src/decision-model';
import {entryConfirmation} from '../src/multi-timeframe';
import {dashboardData} from './data';
import type {Market} from '../src/types';
import {technicalContext,orderbookContext} from '../src/market-context';

export const metricHelp=[
 'Le medie di 20 e 50 candele mostrano la direzione di fondo. Prezzo sopra entrambe in ordine crescente favorisce BUY; ordine inverso SELL.',
 'Variazione del prezzo nelle ultime quattro candele chiuse: positiva favorisce BUY, negativa SELL.',
 'Confronto con Bitcoin: positivo significa che questa crypto ha fatto meglio. Da solo non è un invito a comprare.',
 'Il prezzo supera il massimo delle venti candele precedenti. Una rottura può fallire; il voto confluisce nei pattern.',
 'Quanto sono irregolari le variazioni di prezzo. Misura rischio, non una direzione di acquisto o vendita.',
 'ATR: ampiezza media delle ultime 14 candele, incluse le distanze dalla chiusura precedente. Aiuta a dimensionare gli stop.',
 'Volatilità delle ultime 5 barre divisa per quella delle ultime 20. Sotto 1 indica compressione, non anticipa la direzione.',
 'Quanto si muove come Bitcoin, da −1 a +1. Non viene calcolata confrontando Bitcoin con sé stesso.',
 'Volume dell’ultima candela rispetto alla media delle precedenti 19. 2× significa scambi doppi, non necessariamente acquisti.',
 'Distanza dalla media dei prezzi pesata per i volumi. È un’approssimazione, non il VWAP di ogni singolo scambio.',
 'Differenza tra acquisti e vendite aggressivi. Fonte non collegata: nessun segnale disponibile.',
 'Differenza tra prezzo di acquisto e vendita. 100 punti base = 1%. È un costo, non un voto direzionale.',
 'Quantità di ordini vicini al prezzo: poca profondità aumenta lo slippage. Fonte non collegata.',
 'Scarto tra prezzo visualizzato ed eseguito. La stima reale del book non è collegata.',
 'Pagamento periodico dei derivati tra compratori e venditori. Non disponibile qui: non confonderlo con zero costi.',
 'Numero di contratti derivati aperti. Non disponibile: nessun voto.',
 'Velocità di crescita delle citazioni sui social. Fonte non collegata.',
 'Numero di autori distinti sui social. Fonte non collegata.',
 'Tono dei post originali. Fonte non collegata.',
 'Concentrazione dei messaggi fra pochi autori. Fonte non collegata.',
 'Contesto della riduzione periodica delle nuove emissioni BTC. Non incluso nel voto attuale.',
 'Tendenza di Bitcoin su orizzonti lunghi. La serie settimanale non è collegata.',
 'Utilizzo della rete Solana, distinto dal suo prezzo. Fonte non collegata.',
 'Eventi relativi a Binance e BNB Chain. Fonte non collegata.',
 'Riferimenti diretti o vaghi di Musk a DOGE. Fonte non collegata: nessuna interpretazione inventata.'
];
export function suggestConditions(m:Market){
 const rows=m.candles.slice(-21),last=Number(m.ask);
 if(rows.length<15||!Number.isFinite(last)||last<=0)throw new Error('Candele insufficienti per proporre condizioni');
 const tr=rows.slice(1).map((r,i)=>Math.max(Number(r.high)-Number(r.low),Math.abs(Number(r.high)-Number(rows[i].close)),Math.abs(Number(r.low)-Number(rows[i].close))));
 if(tr.some(v=>!Number.isFinite(v)||v<0))throw new Error('Candele non valide');
 const atr=tr.slice(-14).reduce((a,b)=>a+b,0)/14;
 const support=Math.min(...rows.slice(-20).map(r=>Number(r.low)));
 const resistance=Math.max(...rows.slice(-20).map(r=>Number(r.high)));
 const stopPct=Math.min(5,Math.max(.5,atr/last*200));
 return {stopPct:Number(stopPct.toFixed(2)),targetPct:Number((stopPct*2).toFixed(2)),trailPct:Number(Math.min(5,Math.max(.5,atr/last*150)).toFixed(2)),atr,support,resistance,
 reason:'Bozza tecnica: stop a circa 2 ATR, tra 0,5% e 5%; obiettivo a due volte la distanza dello stop; trailing a circa 1,5 ATR. Sono euristiche modificabili, non parametri ottimali validati.',
 warning:support<last*(1-stopPct/100)?'Il supporto recente è più lontano dello stop proposto: un normale ritracciamento potrebbe attivarlo.':''};
}
const cache=new Map<string,{until:number,value:Promise<any>}>();
export function deskData(root:string,mode:string,asset:string,quote:string,product:string,style:string){
 if(!['live','demo'].includes(mode)||!['BTC','ETH','SOL','BNB','DOGE'].includes(asset)||!['EUR','USDC'].includes(quote)||!['spot','xperp'].includes(product)||!['daily','selective'].includes(style))throw new Error('Selezione del ticket non valida; usare Conto reale o OKX Demo');
 const key=JSON.stringify([root,mode,asset,quote,product,style]),old=cache.get(key);
 if(old&&old.until>Date.now())return old.value;
 const value=readDesk(root,mode,asset,quote,product,style).catch(e=>{cache.delete(key);throw e;});cache.set(key,{until:Date.now()+10000,value});return value;
}
async function readDesk(root:string,mode:string,asset:string,quote:string,product:string,style:string){
 const c=validate(JSON.parse(readFileSync(join(root,existsSync(join(root,'config.local.json'))?'config.local.json':'config.json'),'utf8')));c.mode=mode as any;
 const api=new OKX(c);
 // Every call in this module is read-only. No order, leverage or transfer endpoint.
 const get=(path:string)=>api.request('GET',path);
 const instruments=await get('/api/v5/account/instruments?instType='+(product==='spot'?'SPOT':'FUTURES'));
 const instrument=instruments.find((i:any)=>i.state==='live'&&(product==='spot'?i.instId===asset+'-'+quote:i.ruleType==='xperp'&&i.ctType==='linear'&&i.settleCcy==='USDC'&&i.instId.startsWith(asset+'-USD_UM_XPERP-')));
 if(!instrument)throw new Error('Strumento non disponibile sul conto per questa selezione');
 const id=encodeURIComponent(instrument.instId),bar=style==='daily'?'1H':'4H';
 const [ticks,candles,balances,positions,fee,fx,book,trades,weekly,oi,funding]=await Promise.all([
  get('/api/v5/market/ticker?instId='+id),get('/api/v5/market/candles?instId='+id+'&bar='+bar+'&limit=100'),api.balance(),get('/api/v5/account/positions'),
  get('/api/v5/account/trade-fee?instType='+(product==='spot'?'SPOT&instId='+id:'FUTURES&instFamily='+encodeURIComponent(instrument.instFamily))).catch(()=>[]),
  get('/api/v5/market/ticker?instId=USDC-EUR').catch(()=>[]),
  get('/api/v5/market/books?instId='+id+'&sz=20').catch(()=>[]),get('/api/v5/market/trades?instId='+id+'&limit=100').catch(()=>[]),
  get('/api/v5/market/candles?instId=BTC-'+(product==='spot'?quote:'USDC')+'&bar=1W&limit=100').catch(()=>[]),
  product==='xperp'?get('/api/v5/public/open-interest?instType=FUTURES&instId='+id).catch(()=>[]):Promise.resolve([]),
  product==='xperp'?get('/api/v5/public/funding-rate?instId='+id).catch(()=>[]):Promise.resolve([])
 ]);
 const parse=(rows:any[])=>rows.filter(x=>x[8]==='1').map(x=>({ts:Number(x[0]),open:x[1],high:x[2],low:x[3],close:x[4],volume:x[5]})).sort((a,b)=>a.ts-b.ts);
 const t=ticks[0];if(!t||Date.now()-Number(t.ts)>60000||Number(t.ts)>Date.now()+5000)throw new Error('Quotazione mancante o scaduta');
 const m:Market={instId:instrument.instId,asset,bid:t.bidPx,ask:t.askPx,ts:Number(t.ts),step:instrument.lotSz,min:instrument.minSz,tick:instrument.tickSz,barMs:style==='daily'?3600000:14400000,candles:parse(candles)};
 if(style==='daily'){const extra=await Promise.all(['4H','15m'].map(b=>get('/api/v5/market/candles?instId='+id+'&bar='+b+'&limit=100')));m.entryFrames={context:parse(extra[0]),timing:parse(extra[1])};}
 const local=dashboardData(root,mode),decision=evaluate(m,local.decisionProfile??DEFAULT_PROFILE,Date.now());
 const confirmation=style==='daily'?entryConfirmation(m,Date.now()):null;
 const context=book[0]&&Math.abs(Date.now()-Number(book[0].ts))<60000?orderbookContext(book[0],trades.filter((t:any)=>Math.abs(Date.now()-Number(t.ts))<60000),Number(m.ask),product==='xperp'?Number(instrument.ctVal):1):null;
 const benchmark=asset==='BTC'?null:await get('/api/v5/market/candles?instId=BTC-'+(product==='spot'?quote:'USDC')+'&bar='+bar+'&limit=100').catch(()=>null);
 const comparison=benchmark?{...m,asset:'BTC',instId:'BTC-'+quote,candles:parse(benchmark)}:null;
 const list=analyses(comparison?[m,comparison]:[m])[0].analyses.map(a=>{const vote=decision.contributions.find(f=>f.id===a.id);return {...a,help:metricHelp[a.id-1],weight:vote?.weight??0,vote:a.status!=='calculated'?'Indisponibile':vote?(vote.buy?'BUY':vote.sell?'SELL':'NEUTRO'):a.id===12?'COSTO / FILTRO':'CONTESTO',buy:vote?.buy??0,sell:vote?.sell??0};});
 if(context){for(const [id,value,note,help] of [
  [11,context.aggressor,'Campione degli ultimi 100 scambi, limitato a 60 secondi.','Da −1 a +1: positivo indica più volume acquistato subito, negativo più volume venduto subito. Un piccolo campione può cambiare rapidamente; non prova la direzione futura.'],
  [13,{buy:context.bidDepth,sell:context.askDepth},'Controvalore dei primi 20 livelli entro ±0,5% dal centro dello spread.','Somma degli ordini vicini al prezzo. Maggiore profondità può assorbire ordini più grandi. Gli ordini possono essere cancellati e non rappresentano tutta la liquidità.'],
  [14,context.slippageBps,'Simulazione di acquisto di 10 unità della valuta quotata sul book corrente, fee escluse.','Costo aggiuntivo rispetto alla migliore offerta, in punti base: 100 = 1%. Se il book non basta, il valore non è disponibile. Il prezzo può cambiare prima dell’esecuzione.']
 ] as const){const a=list.find(x=>x.id===id)!;if(value!=null)Object.assign(a,{status:'calculated',value,note,help,vote:'CONTESTO'});}}
 const setContext=(id:number,value:any,note:string,help:string)=>Object.assign(list.find(x=>x.id===id)!,{status:'calculated',value,note,help,vote:'CONTESTO',weight:0});
 const weeks=parse(weekly),wc=weeks.map(x=>Number(x.close));
 if(wc.length>=50&&wc.every(x=>Number.isFinite(x)&&x>0))setContext(22,{close:wc.at(-1),ma20:wc.slice(-20).reduce((a,b)=>a+b,0)/20,ma50:wc.slice(-50).reduce((a,b)=>a+b,0)/50},'Bitcoin: candele settimanali chiuse, stessa valuta spot.','Confronta Bitcoin con il suo prezzo medio di 20 e 50 settimane. Sopra entrambe indica forza di lungo periodo; sotto entrambe debolezza. È contesto, non prevede il prossimo movimento.');
 const fresh=(v:any)=>v&&Number.isFinite(Number(v.ts))&&Math.abs(Date.now()-Number(v.ts))<60000;
 if(fresh(oi[0])&&oi[0].oi!==''&&Number.isFinite(Number(oi[0].oi)))setContext(16,Number(oi[0].oi),'Contratti aperti dello strumento selezionato, fonte OKX.','Ogni contratto aperto lega un compratore e un venditore. Un numero alto indica partecipazione, non che il prezzo salirà. Per studiarne la variazione serve uno storico.');
 if(fresh(funding[0])&&funding[0].fundingRate!==''&&Number.isFinite(Number(funding[0].fundingRate)))setContext(15,Number(funding[0].fundingRate)*100,'Tasso percentuale del periodo pubblicato da OKX, non annualizzato.','Pagamento periodico fra posizioni long e short: tasso positivo significa in genere che il long paga lo short; negativo il contrario. Può cambiare e va verificato prima di confermare su OKX.');
 if(product==='spot')for(const id of [15,16])Object.assign(list.find(x=>x.id===id)!,{vote:'NON APPLICABILE',note:'Lo spot non ha funding o contratti derivati aperti.',help:'Questa misura riguarda i derivati. Per lo spot selezionato non è applicabile; non significa che i derivati abbiano costo zero.'});
 const details=balances[0]?.details;if(!Array.isArray(details))throw new Error('Saldo OKX non verificabile');
 const rate=Number(fx[0]?.askPx),fxFresh=Number.isFinite(rate)&&rate>0&&Date.now()-Number(fx[0].ts)<60000;
 const feeRaw=fee[0]?.feeGroup?.find((g:any)=>g.groupId===instrument.groupId)?.taker??(product==='xperp'?fee[0]?.takerUSDC:fee[0]?.taker);
 return {at:Date.now(),mode,style,product,quote:product==='spot'?quote:'USD',settleCcy:product==='spot'?quote:'USDC',market:m,
  instrument:{instId:instrument.instId,minSz:instrument.minSz,lotSz:instrument.lotSz,tickSz:instrument.tickSz,ctVal:instrument.ctVal,ctMult:instrument.ctMult,ctValCcy:instrument.ctValCcy},
  wallet:details.filter((d:any)=>['EUR','USDC','BTC','ETH','SOL','BNB','DOGE'].includes(d.ccy)).map((d:any)=>({ccy:d.ccy,available:d.availBal,total:d.cashBal})),
  positions:positions.filter((p:any)=>Number(p.pos)!==0).map((p:any)=>({instId:p.instId,size:p.pos,margin:p.margin,leverage:p.lever,marginMode:p.mgnMode})),
  usdcEUR:fxFresh?rate:null,feeBps:feeRaw!=null&&feeRaw!==''&&Number.isFinite(Number(feeRaw))?Math.max(0,-Number(feeRaw)*10000):null,
  decision,confirmation,analyses:list,technical:technicalContext(m),suggestions:suggestConditions(m),limits:local.settings,
  ai:{...local.ai,contextNote:'Il parere IA disponibile riguarda la coppia spot EUR del motore. Non è una valutazione dedicata a questo ordine o alla leva.'},
  execution:'exchange_confirmation',exchangeUrl:product==='spot'?'https://www.okx.com/it/trade-spot/'+instrument.instId.toLowerCase():'https://www.okx.com/it/trade-futures/'+instrument.instId.toLowerCase()};
}
