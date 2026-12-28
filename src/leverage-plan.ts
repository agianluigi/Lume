import {dec,fmt,div,floorStep,SCALE,bps} from './money';

// Pure planning only. This module cannot place orders or alter account settings.
export interface LeverageQuote {
 instId:string; instType:string; ruleType:string; state:string; ctType:string;
 settleCcy:string; ctVal:string; ctValCcy:string; lotSz:string; minSz:string;
 tickSz:string; ask:string; bid:string; ts:number;
}
export interface LeverageBudget {
 marginEUR:string; maxLeverage:number; usedMarginEUR:string; reservedFeesEUR:string;
 lossesEUR:string; orderNotionalEUR:string; maxLossEUR:string; feeBps:number;
 stopBps:number; maxSpreadBps:number; buysToday:number; maxBuysPerDay:number;
}
export interface Conversion {
 // Explicit conversions: never assume USD == USDC or USDC == EUR.
 usdToUSDC:string; usdcToEUR:string; ts:number;
}
const ceilDiv=(a:bigint,b:bigint)=>(a+b-1n)/b;
function positive(s:string){const n=dec(s);if(n<=0n)throw new Error('Valore non positivo');return n;}
function nonnegative(s:string){const n=dec(s);if(n<0n)throw new Error('Valore negativo');return n;}
function fresh(ts:number,now:number){if(!Number.isFinite(ts)||ts>now+5000||now-ts>60000)throw new Error('Quotazione o cambio scaduto');}
export function planIsolatedLong(q:LeverageQuote,b:LeverageBudget,fx:Conversion,now=Date.now()){
 fresh(q.ts,now);fresh(fx.ts,now);
 if(q.instType!=='FUTURES'||q.ruleType!=='xperp'||q.state!=='live'||q.ctType!=='linear'||q.settleCcy!=='USDC')throw new Error('Contratto X-Perp USDC non supportato');
 const asset=q.instId.split('-')[0];
 if(!['BTC','ETH','SOL','BNB','DOGE'].includes(asset)||q.ctValCcy!==asset||!q.instId.startsWith(asset+'-USD_UM_XPERP-'))throw new Error('Strumento non ammesso');
 if(!Number.isInteger(b.maxLeverage)||b.maxLeverage<1||b.maxLeverage>4)throw new Error('Leva oltre il limite 4x');
 const budget=positive(b.marginEUR);if(budget>dec('25'))throw new Error('Budget oltre 25 EUR');
 for(const n of [b.feeBps,b.stopBps,b.maxSpreadBps,b.buysToday,b.maxBuysPerDay])if(!Number.isInteger(n)||n<0)throw new Error('Soglie non valide');
 if(b.feeBps>1000||b.stopBps!==500||b.maxSpreadBps>10000||b.maxBuysPerDay<1||b.buysToday>=b.maxBuysPerDay)throw new Error('Limiti operativi non rispettati');
 const losses=nonnegative(b.lossesEUR),lossCap=positive(b.maxLossEUR);
 if(losses>=lossCap)throw new Error('Limite di perdita raggiunto');
 const available=budget-nonnegative(b.usedMarginEUR)-nonnegative(b.reservedFeesEUR)-losses;
 if(available<=0n)throw new Error('Budget leva esaurito');
 const ask=positive(q.ask),bid=positive(q.bid),tick=positive(q.tickSz),step=positive(q.lotSz),min=positive(q.minSz),value=positive(q.ctVal);
 if(bid>ask||ask-bid>bps(bid,b.maxSpreadBps))throw new Error('Spread non valido');
 const usdToUSDC=positive(fx.usdToUSDC),usdcToEUR=positive(fx.usdcToEUR);
 // Round the buy limit up, and each monetary liability up, never down.
 const price=ceilDiv(ask,tick)*tick;
 const cost=(quantity:bigint)=>{
  const usd=ceilDiv(quantity*value*price,SCALE*SCALE);
  const usdc=ceilDiv(usd*usdToUSDC,SCALE);
  const eur=ceilDiv(usdc*usdcToEUR,SCALE);
  const margin=ceilDiv(eur,BigInt(b.maxLeverage));
  const fees=ceilDiv(eur*BigInt(b.feeBps)*2n,10000n);
  return {eur,margin,fees};
 };
 const requested=positive(b.orderNotionalEUR);
 const totalNotionalCap=budget*BigInt(b.maxLeverage);
 const notionalLimit=requested<totalNotionalCap?requested:totalNotionalCap;
 const eurPerContract=ceilDiv(ceilDiv(ceilDiv(value*price,SCALE)*usdToUSDC,SCALE)*usdcToEUR,SCALE);
 let qty=floorStep(div(notionalLimit,eurPerContract),step);
 const perStep=cost(step);
 const budgetQty=(available/(perStep.margin+perStep.fees))*step;
 if(qty>budgetQty)qty=budgetQty;
 const riskPerStep=ceilDiv(perStep.eur*BigInt(b.stopBps),10000n)+perStep.fees;
 const lossQty=((lossCap-losses)/riskPerStep)*step;
 if(qty>lossQty)qty=lossQty;
 const computed=cost(qty);
 if(qty<min||qty<=0n)throw new Error('Budget inferiore al minimo del contratto');
 if(computed.margin+computed.fees>available||computed.eur>notionalLimit)throw new Error('Dimensionamento oltre budget');
 const stop=floorStep(price-bps(price,b.stopBps),tick);
 if(stop<=0n||stop>=bid)throw new Error('Stop non valido');
 return {status:'plan_only' as const,instId:q.instId,side:'buy' as const,tdMode:'isolated' as const,
  leverage:b.maxLeverage,contracts:fmt(qty),limitPrice:fmt(price),stopPrice:fmt(stop),
  notionalEUR:fmt(computed.eur),marginEUR:fmt(computed.margin),reservedRoundTripFeesEUR:fmt(computed.fees),
  plannedStopLossEUR:fmt(ceilDiv(computed.eur*BigInt(b.stopBps),10000n)+computed.fees),
  remainingBudgetEUR:fmt(available-computed.margin-computed.fees),
  // Not an OKX request body: execution/reconciliation is deliberately absent.
  executionEnabled:false as const};
}
