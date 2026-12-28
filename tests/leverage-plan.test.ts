import {test,expect} from 'bun:test';
import {planIsolatedLong,type LeverageQuote,type LeverageBudget} from '../src/leverage-plan';
import {dec} from '../src/money';
const now=1800000000000;
const q:LeverageQuote={instId:'BTC-USD_UM_XPERP-310404',instType:'FUTURES',ruleType:'xperp',state:'live',ctType:'linear',settleCcy:'USDC',ctVal:'0.0001',ctValCcy:'BTC',lotSz:'1',minSz:'1',tickSz:'0.1',ask:'60000',bid:'59999',ts:now};
const budget:LeverageBudget={marginEUR:'25',maxLeverage:4,usedMarginEUR:'0',reservedFeesEUR:'0',lossesEUR:'0',orderNotionalEUR:'100',maxLossEUR:'5',feeBps:20,stopBps:500,maxSpreadBps:50,buysToday:0,maxBuysPerDay:3};
const fx={usdToUSDC:'1',usdcToEUR:'0.92',ts:now};
test('4x isolated plan reserves both fees and margin inside 25 EUR',()=>{
 const p=planIsolatedLong(q,budget,fx,now);
 expect(p.contracts).toBe('16');expect(p.stopPrice).toBe('57000');
 expect(dec(p.plannedStopLossEUR)).toBeLessThanOrEqual(dec('5'));
 expect(dec(p.marginEUR)+dec(p.reservedRoundTripFeesEUR)).toBeLessThanOrEqual(dec('25'));
 expect(p.tdMode).toBe('isolated');expect(p.executionEnabled).toBe(false);
});
test('existing reservations and losses consume the same shared budget',()=>{
 const p=planIsolatedLong(q,{...budget,usedMarginEUR:'20',lossesEUR:'1',reservedFeesEUR:'1'},fx,now);
 expect(p.contracts).toBe('2');expect(dec(p.remainingBudgetEUR)).toBeGreaterThanOrEqual(0n);
});
test('USD USDC conversion is explicit and affects sizing',()=>{
 expect(planIsolatedLong(q,budget,{...fx,usdToUSDC:'1.2'},now).contracts).toBe('13');
 expect(()=>planIsolatedLong(q,budget,{...fx,usdToUSDC:'0'},now)).toThrow();
});
test('personal BTC can never be selected as collateral',()=>{
 expect(()=>planIsolatedLong({...q,settleCcy:'BTC'},budget,fx,now)).toThrow('non supportato');
});
test('unknown products, stale tickers and stale FX are rejected',()=>{
 expect(()=>planIsolatedLong({...q,ruleType:'normal'},budget,fx,now)).toThrow();
 expect(()=>planIsolatedLong({...q,ts:now-180000},budget,fx,now)).toThrow('scaduto');
 expect(()=>planIsolatedLong(q,budget,{...fx,ts:now-180000},now)).toThrow('scaduto');
});
test('caps and malformed risk inputs fail closed',()=>{
 for(const change of [{maxLeverage:5},{marginEUR:'26'},{lossesEUR:'-1'},{usedMarginEUR:'-1'},{feeBps:-1},{buysToday:3},{lossesEUR:'5'},{stopBps:100}])
  expect(()=>planIsolatedLong(q,{...budget,...change},fx,now)).toThrow();
});
test('minimum order is never rounded up beyond remaining money',()=>{
 expect(()=>planIsolatedLong(q,{...budget,usedMarginEUR:'24.9'},fx,now)).toThrow('minimo');
});
test('original 15 EUR per-order notional limit remains respected',()=>{
 const p=planIsolatedLong(q,{...budget,orderNotionalEUR:'15'},fx,now);
 expect(p.contracts).toBe('2');expect(dec(p.notionalEUR)).toBeLessThanOrEqual(dec('15'));
});
