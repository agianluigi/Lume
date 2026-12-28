import type { Market } from './types';
const names=['Trend giornaliero/settimanale','Momentum','Forza relativa rispetto a BTC','Rottura intervallo','Volatilità realizzata','ATR percentuale','Compressione volatilità','Correlazione con BTC','Volume relativo','Distanza dal VWAP','Squilibrio acquisti/vendite aggressivi','Spread','Profondità book','Slippage stimato','Funding','Open interest','Accelerazione menzioni X','Autori distinti X','Sentiment post originali','Concentrazione autori','Ciclo halving BTC','Regime BTC di lungo periodo','Attività rete Solana','Eventi Binance/BNB Chain','Riferimenti espliciti/indiretti Musk a DOGE'];
const mean=(v:number[])=>v.reduce((a,b)=>a+b,0)/v.length;
const sd=(v:number[])=>Math.sqrt(mean(v.map(x=>(x-mean(v))**2)));
export function analyses(items:Market[]) {
  return items.map(m=>{
    const c=m.candles, values=c.map(x=>Number(x.close)), last=values.at(-1)!;
    const data=new Map<number,{value:unknown;note:string}>();
    if(c.length>=50 && values.every(x=>Number.isFinite(x)&&x>0)) {
      const returns=values.slice(1).map((x,i)=>Math.log(x/values[i]));
      const tr=c.slice(1).map((x,i)=>Math.max(Number(x.high)-Number(x.low),Math.abs(Number(x.high)-values[i]),Math.abs(Number(x.low)-values[i])));
      const recent=c.slice(-20),volume=recent.map(x=>Number(x.volume));
      const weighted=recent.reduce((s,x)=>s+Number(x.close)*Number(x.volume),0)/volume.reduce((a,b)=>a+b,0);
      data.set(1,{value:{ma20:mean(values.slice(-20)),ma50:mean(values.slice(-50)),close:last},note:'Solo timeframe corrente; contesto settimanale non ancora integrato'});
      data.set(2,{value:last/values.at(-5)!-1,note:'Rendimento su quattro barre chiuse'});
      data.set(4,{value:last>Math.max(...c.slice(-21,-1).map(x=>Number(x.high))),note:'Breakout sopra massimi delle venti barre precedenti'});
      data.set(5,{value:sd(returns.slice(-20)),note:'Deviazione standard dei log-rendimenti per barra, non annualizzata'});
      data.set(6,{value:mean(tr.slice(-14))/last,note:'ATR semplice 14 / ultimo prezzo, non Wilder'});
      data.set(7,{value:sd(returns.slice(-5))/sd(returns.slice(-20)),note:'Rapporto volatilità 5/20 barre'});
      data.set(9,{value:Number(c.at(-1)!.volume)/mean(volume.slice(0,-1)),note:'Ultima barra rispetto alle precedenti 19'});
      data.set(10,{value:last/weighted-1,note:'Approssimazione con chiusure e volumi di 20 barre; non VWAP da singoli trade'});
      const btc=items.find(x=>x.asset==='BTC');
      if(btc&&m.asset!=='BTC') {
        const paired=c.map(x=>({a:Number(x.close),b:Number(btc.candles.find(y=>y.ts===x.ts)?.close)})).filter(x=>Number.isFinite(x.b)&&x.b>0).slice(-21);
        if(paired.length===21) {
          data.set(3,{value:(paired.at(-1)!.a/paired[0].a)/(paired.at(-1)!.b/paired[0].b)-1,note:'Rendimento relativo su 20 barre sincronizzate'});
          const ar=paired.slice(1).map((x,i)=>Math.log(x.a/paired[i].a)),br=paired.slice(1).map((x,i)=>Math.log(x.b/paired[i].b));
          data.set(8,{value:mean(ar.map((x,i)=>(x-mean(ar))*(br[i]-mean(br))))/(sd(ar)*sd(br)),note:'Correlazione dei log-rendimenti su 20 barre sincronizzate'});
        }
      }
    }
    data.set(12,{value:(Number(m.ask)/Number(m.bid)-1)*10000,note:'Spread in punti base allo snapshot'});
    for(const [id,entry] of data) if(typeof entry.value==='number'&&!Number.isFinite(entry.value))data.delete(id);
    return {instId:m.instId,asOf:m.ts,barMs:m.barMs,analyses:names.map((name,i)=>({id:i+1,name,status:data.has(i+1)?'calculated':'unavailable',...(data.get(i+1)??{value:null,note:'Non implementato o fonte/dati sufficienti non disponibili'})}))};
  });
}
