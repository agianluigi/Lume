import {test,expect} from 'bun:test';
import {backtest} from '../src/backtest';
import type {Config,Market} from '../src/types';
const h=3600000;
const c:Config={mode:'fake',style:'daily',quote:'EUR',host:'',slots:[],initialCash:'777',
 feeBps:100,slippageBps:100,risk:{budget:'1000',orderEUR:'1000',maxTotalBps:10000,
 maxAssetBps:10000,maxLossEUR:'500',stopBps:3000,takeProfitBps:5000,maxHoldHours:96,maxBuysPerDay:3,maxSpreadBps:10}};
function market(asset='BTC',start=0,end=53,rise=false):Market{
 return {asset,instId:asset+'-EUR',bid:'999',ask:'999',ts:0,barMs:h,step:'1',min:'1',
 candles:Array.from({length:end-start},(_,i)=>{
 const k=i+start,close=String(rise&&k<50?50+k:100);
 return {ts:k*h,close,high:close,low:close,volume:'1'};
 })};
}
test('common start, missing interior and final bars, no future tail',()=>{
 const a=market('BTC',0,56),b=market('ETH',1,55);
 b.candles.splice(52,1);
 const r=backtest(c,[a,b]);
 expect([r.startTs,r.endTs,r.barsEvaluated.n]).toEqual([52*h,55*h,3]);
 a.candles[55].close='99999';
 expect(backtest(c,[a,b])).toEqual(r);
 expect(r.equalWeight?.cash).toBe(String(183.51196));
});
test('flat price: 9 units at 101.0505 plus 1% once, no exit charge',()=>{
 const r=backtest(c,[market()]);
 expect(r.trades).toBe(0);
 expect(r.equalWeight?.finalEquity).toBe('981.450955');
 expect(r.equalWeight?.maxDrawdown).toBeCloseTo(0.018549045,10);
 expect(r.strategy?.netReturn).toBe(0);
});
test('identical paper fills match exactly including exposure and drawdown',()=>{
 const r=backtest(c,[market('BTC',0,53,true)]);
 expect(r.trades).toBe(1);
 expect(r.equalWeight).toEqual({...r.strategy,targetBps:10000});
});
test('signal does not see execution candle until next bar',()=>{
 const a=market('BTC',0,51);
 a.candles[50].close='150';
 expect(backtest(c,[a]).trades).toBe(0);
 a.candles.push({...a.candles[50],ts:51*h,close:'100'});
 expect(backtest(c,[a]).trades).toBe(1);
});
test('no common window or no assets',()=>{
 for(const ms of [[],[market('BTC',0,50)],[market(),market('ETH',53,110)]]){
 const r=backtest(c,ms);
 expect(r.status).toBe('insufficient_common_data');
 expect([r.strategy,r.finalEquity,r.buyAndHoldEqualWeight,r.withCash,r.startTs,r.endTs]).toEqual(Array(6).fill(null));
 }
});
test('ex ante cash sleeve, drift, residual lots and no target',()=>{
 const a=market(),cfg={...c,risk:{...c.risk!,maxTotalBps:5000}};
 a.candles[52].close='200';
 const r=backtest(cfg,[a]);
 expect(r.withCash?.cash).toBe('591.75598');
 expect(r.withCash?.finalEquity).toBe('1391.75598');
 expect(r.withCash?.meanExposure).toBeCloseTo((800/991.75598+800/1391.75598)/3,10);
 expect(backtest({...c,risk:null},[a]).withCash).toBeNull();
});
test('CLI result JSON and original fields',()=>{
 const r=JSON.parse(JSON.stringify({warnings:[],result:backtest(c,[market()])})).result;
 expect(r.barsEvaluated).toEqual({n:3});
 expect(r.barsAvailable).toBe(53);
 expect(r.finalEquity).toBe('1000');
 expect(r.buyAndHoldEqualWeight).toBe(r.equalWeight.finalEquity);
 expect(r.maxDrawdown).toBe(0);
 expect(r.limitations.length).toBeGreaterThan(0);
});

test('fall then recovery retains peak drawdown and cash',()=>{
 const a=market();
 a.candles[51].close='50';
 const r=backtest(c,[a]);
 expect(r.equalWeight?.maxDrawdown).toBeCloseTo(0.468549045,10);
 expect(r.equalWeight?.netReturn).toBeCloseTo(-0.018549045,10);
});
test('invalid universe and duplicate timestamps rejected',()=>{
 const a=market();
 expect(()=>backtest(c,[a,a])).toThrow();
 a.candles.push(a.candles[0]);
 expect(()=>backtest(c,[a])).toThrow();
});
