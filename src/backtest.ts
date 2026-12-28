import { Store } from './store';
import { simulate } from './engine';
import type { Config,Market,Candle } from './types';
import { fmt,dec,mul,div,bps,floorStep } from './money';

function metrics(capital:bigint) {
  let peak=capital, drawdown=0, exposure=0, count=0;
  return (value:bigint,cash:bigint)=>{
    if(value<0n || cash<0n || cash>value) throw new Error('Valutazione non valida');
    if(value>peak) peak=value;
    drawdown=Math.max(drawdown,Number(peak-value)/Number(peak));
    exposure+=value ? Number(value-cash)/Number(value) : 0;
    return {finalEquity:fmt(value),cash:fmt(cash),netReturn:Number(value-capital)/Number(capital),
      maxDrawdown:drawdown,meanExposure:exposure/++count};
  };
}

// Same sizing as strategy.ts and same quote fees as ledger.paperFill.
// Unspent lot rounding and allocations below minimum stay in cash.
function hold(c:Config,capital:bigint,targetBps:number,first:Market[]) {
  const allocation=bps(capital,targetBps)/BigInt(first.length);
  let cash=capital;
  const quantities=first.map(m=>{
    const ask=dec(m.ask), price=ask+bps(ask,c.slippageBps);
    const lots=floorStep(div(allocation,price+bps(price,c.feeBps)),dec(m.step));
    const qty=lots>=dec(m.min)?lots:0n;
    const gross=mul(qty,price);
    cash-=gross+bps(gross,c.feeBps);
    return qty;
  });
  const mark=metrics(capital);
  return (snapshot:Market[])=>{
    const value=snapshot.reduce((v,m,i)=>v+mul(quantities[i],dec(m.bid)),cash);
    return {targetBps,...mark(value,cash)};
  };
}

export function backtest(config:Config,items:Market[]) {
  const c={...config,mode:'fake' as const};
  const capital=dec(c.risk?.budget??c.initialCash);
  const target=c.risk?.maxTotalBps??null;
  if(capital<=0n || (target!==null && (!Number.isInteger(target)||target<0||target>10000)))
    throw new Error('Capitale o esposizione non validi');
  const universe=items.map(m=>m.instId);
  if(new Set(universe).size!==items.length) throw new Error('Strumento duplicato');
  const markets=items.map(m=>{
    if(m.barMs!==items[0].barMs || !(m.barMs>0)) throw new Error('Intervalli incompatibili');
    const candles=[...m.candles].sort((a,b)=>a.ts-b.ts);
    if(candles.some((x,i)=>!Number.isSafeInteger(x.ts)||x.ts===candles[i-1]?.ts||dec(x.close)<=0n))
      throw new Error('Candela non valida o duplicata');
    return {...m,candles};
  });
  const dates=[...new Set(markets.flatMap(m=>m.candles.map(x=>x.ts)))].sort((a,b)=>a-b);
  const store=new Store(':memory:');
  const mark=metrics(capital);
  let startTs:number|null=null,endTs:number|null=null,n=0,trades=0;
  let full:ReturnType<typeof hold>|undefined, comparable:typeof full;
  let strategy:ReturnType<typeof mark>|null=null;
  type Reference=ReturnType<ReturnType<typeof hold>>;
  let equalWeight:Reference|null=null,withCash:Reference|null=null;
  try {
    for(const ts of dates) {
      const snapshot=markets.flatMap(m=>{
        const candle=m.candles.find(x=>x.ts===ts);
        const past=m.candles.filter(x=>x.ts+m.barMs<=ts);
        if(!candle || past.length<50) return [];
        const closed=(xs:Candle[],ms:number)=>xs.filter(x=>x.ts+ms<=ts+m.barMs).sort((a,b)=>a.ts-b.ts);
        const entryFrames=m.entryFrames && {
          context:closed(m.entryFrames.context,14400000), timing:closed(m.entryFrames.timing,900000)
        };
        const exitCandles=m.exitCandles && closed(m.exitCandles,m.exitBarMs??m.barMs);
        const bid=dec(candle.close);
        return [{...m,entryFrames,exitCandles,bid:fmt(bid),ask:fmt(bid+bps(bid,5)),ts:ts+m.barMs,candles:past}];
      });
      if(snapshot.length!==markets.length) continue;
      const now=ts+snapshot[0].barMs;
      if(startTs===null){
        startTs=now;
        full=hold(c,capital,10000,snapshot);
        if(target!==null) comparable=hold(c,capital,target,snapshot);
      }
      const result=simulate(store,c,snapshot,'historical-'+ts,now,[]);
      strategy=mark(dec(result.equity),dec(result.portfolio.cash));
      equalWeight=full!(snapshot);
      withCash=comparable?.(snapshot)??null;
      endTs=now;
      n++;
      trades+=result.orders.length;
    }
    return {barsAvailable:dates.length,barsEvaluated:{n},trades,finalEquity:strategy?.finalEquity??null,
      maxDrawdown:strategy?.maxDrawdown??0,buyAndHoldEqualWeight:equalWeight?.finalEquity??null,
      status:n?'ok':'insufficient_common_data',startTs,endTs,universe,initialCapital:fmt(capital),
      strategy,equalWeight,withCash,limitations:[
        'Solo chiusure comuni dopo 50 barre per strumento. Nessun riempimento dei buchi. Tempi UTC in ms di esecuzione.',
        'Senza barre comuni metriche nulle, maxDrawdown legacy zero. Una barra misura solo il costo iniziale.',
        'Segnale principale su barre precedenti, conferme ausiliarie chiuse entro esecuzione, esecuzione alla chiusura successiva. Spread 5 bps, slippage e commissioni configurati.',
        'Valore al bid senza vendita finale. Rendimento netto dei costi sostenuti, drawdown e media esposizione per barra in frazioni.',
        'Acquisto unico equiponderato al 100% o al limite maxTotalBps se presente. Residui in cassa senza interessi. Esposizione effettiva variabile.',
        'Campione breve, stop alle chiusure senza percorso intrabar. Nessuna prova di redditivita fuori campione.'
      ]};
  } finally { store.close(); }
}

