import type {Market} from './types';
export function technicalContext(m:Market){
 const c=m.candles.map(x=>Number(x.close));if(c.length<50||c.some(x=>!Number.isFinite(x)||x<=0))return [];
 const mean=(x:number[])=>x.reduce((a,b)=>a+b,0)/x.length;
 const changes=c.slice(1).map((v,i)=>v-c[i]).slice(-14),gain=mean(changes.map(x=>Math.max(x,0))),loss=mean(changes.map(x=>Math.max(-x,0)));
 const rsi=loss===0?(gain===0?50:100):100-100/(1+gain/loss);
 const ema=(period:number)=>{let v=c[0];return c.map(x=>(v=x*2/(period+1)+v*(1-2/(period+1))));};
 const e12=ema(12),e26=ema(26),macd=e12.map((v,i)=>v-e26[i]);let signal=macd[0];for(const x of macd)signal=x*.2+signal*.8;
 const last=c.at(-1)!,avg=mean(c.slice(-20)),sd=Math.sqrt(mean(c.slice(-20).map(v=>(v-avg)**2)));
 return [
  {name:'RSI 14 (medie semplici)',value:rsi.toFixed(1),interpretation:rsi>70?'Prezzo salito rapidamente: possibile eccesso, non vendita certa.':rsi<30?'Prezzo sceso rapidamente: possibile eccesso, non acquisto certo.':'Nessun eccesso evidente secondo questo indicatore.',help:'Da 0 a 100 confronta la forza dei rialzi e dei ribassi nelle ultime 14 candele. Sopra 70 o sotto 30 il movimento può essere molto esteso; può restarci a lungo.',vote:'CONTESTO'},
  {name:'MACD 12/26/9',value:(macd.at(-1)!-signal).toFixed(5),interpretation:macd.at(-1)!>signal?'La spinta recente sta migliorando rispetto alla sua media.':'La spinta recente sta peggiorando rispetto alla sua media.',help:'Confronta due medie dei prezzi e una media del loro scarto. Il numero mostrato è lo scarto dalla linea segnale; positivo suggerisce accelerazione rialzista. Non è una previsione.',vote:'CONTESTO'},
  {name:'Bande di Bollinger 20',value:(avg-2*sd).toFixed(5)+' – '+(avg+2*sd).toFixed(5),interpretation:last>avg+2*sd?'Prezzo sopra la banda: movimento forte o eccesso.':last<avg-2*sd?'Prezzo sotto la banda: debolezza o eccesso.':'Prezzo dentro la fascia recente.',help:'Una fascia attorno alla media delle ultime 20 chiusure, larga due deviazioni standard per lato. Non contiene una percentuale garantita dei prezzi futuri; toccarla non obbliga a comprare o vendere.',vote:'CONTESTO'}
 ];
}
export function orderbookContext(book:any,trades:any[],price:number,contractValue=1){
 const bids=(book?.bids??[]).map((r:any)=>[Number(r[0]),Number(r[1])*contractValue]),asks=(book?.asks??[]).map((r:any)=>[Number(r[0]),Number(r[1])*contractValue]);
 if(!bids.length||!asks.length||[...bids,...asks].some(r=>r.some((x:number)=>!Number.isFinite(x)||x<=0)))return null;
 const mid=(bids[0][0]+asks[0][0])/2;
 const depth=(rows:number[][])=>rows.filter(r=>Math.abs(r[0]/mid-1)<=.005).reduce((s,r)=>s+r[0]*r[1],0);
 let cash=10,quantity=0;for(const [p,size] of asks){const cost=Math.min(cash,p*size);quantity+=cost/p;cash-=cost;if(cash<=1e-9)break;}
 let buy=0,sell=0;for(const t of trades){const q=Number(t.sz);if(Number.isFinite(q)&&q>0){if(t.side==='buy')buy+=q;if(t.side==='sell')sell+=q;}}
 return {bidDepth:depth(bids),askDepth:depth(asks),slippageBps:cash<=1e-9&&quantity>0?Math.max(0,(10/quantity/asks[0][0]-1)*10000):null,aggressor:buy+sell?(buy-sell)/(buy+sell):null};
}
