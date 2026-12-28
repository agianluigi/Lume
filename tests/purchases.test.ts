import {test,expect} from 'bun:test';
import {normalizeFill,summarizePurchases,type PurchaseFill} from '../dashboard/purchases';
const fill=(id:string,qty:string,price:string,extra:Partial<PurchaseFill>={}):PurchaseFill=>({id,orderId:id,instId:'ETH-USDC',side:'buy',qty,price,fee:'0',feeCcy:'USDC',at:Number(id),...extra});
test('purchase average is quantity-weighted, not mean of prices',()=>{
 const [g]=summarizePurchases([fill('1','1','10'),fill('2','3','20')]);expect(g.bought).toBe(4);expect(g.spent).toBe(70);expect(g.averageBuy).toBe(17.5);expect(g.averageBuyWithFees).toBe(17.5);
});
test('base and quote fees affect net acquisition cost correctly',()=>{
 const [a]=summarizePurchases([fill('1','10','2',{fee:'-1',feeCcy:'ETH'})]);expect(a.netBought).toBe(9);expect(a.averageBuyWithFees).toBeCloseTo(20/9,8);
 const [b]=summarizePurchases([fill('1','10','2',{fee:'-1',feeCcy:'USDC'})]);expect(b.averageBuyWithFees).toBe(2.1);
});
test('sale removes average inventory cost but does not rewrite purchase history',()=>{
 const [g]=summarizePurchases([fill('1','1','10'),fill('2','3','20'),fill('3','2','25',{side:'sell',fee:'-1'})]);expect(g.averageBuy).toBe(17.5);expect(g.remaining).toBe(2);expect(g.remainingAverage).toBe(17.5);expect(g.realized).toBe(14);
});
test('EUR and USDC purchases are not mixed',()=>{
 expect(summarizePurchases([fill('1','1','10'),fill('2','1','20',{instId:'ETH-EUR'})])).toHaveLength(2);
});
test('missing inventory history makes residual cost unavailable',()=>{
 const [g]=summarizePurchases([fill('1','1','10',{side:'sell'}),fill('2','1','20')]);expect(g.incompleteInventory).toBe(true);expect(g.remainingAverage).toBeNull();expect(g.realized).toBeNull();
});
test('unknown fee currency does not invent a conversion or profit',()=>{
 const [g]=summarizePurchases([fill('1','1','10',{fee:'-1',feeCcy:'OKB'})]);expect(g.averageBuyWithFees).toBeNull();expect(g.realized).toBeNull();
});
test('exchange fills are whitelisted and malformed executions rejected',()=>{
 const r={billId:'1',ordId:'2',instId:'BTC-EUR',side:'buy',fillSz:'0.001',fillPx:'50000',fee:'-0.000001',feeCcy:'BTC',ts:'1794750000000',secret:'not exposed'};
 expect(normalizeFill(r)?.qty).toBe('0.001');expect(JSON.stringify(normalizeFill(r))).not.toContain('secret');expect(()=>normalizeFill({...r,fillSz:'-1'})).toThrow();expect(normalizeFill({...r,instId:'EUR-USDC'})).toBeNull();
});
import {purchasePerformance} from '../dashboard/purchases';
test('individual purchase includes base fees and grouped return is cost-weighted',()=>{const now=Date.now(),rows=[fill('1','2','10',{fee:'-0.2',feeCcy:'ETH'}),fill('2','1','20')];const individual=purchasePerformance(rows,30,now,now);expect(individual.find(r=>r.at===1).pnl).toBeCloseTo(34);const [g]=purchasePerformance(rows,30,now,now,'asset');expect(g.netQty).toBeCloseTo(2.8);expect(g.cost).toBe(40);expect(g.pnl).toBeCloseTo(44);expect(g.pct).toBeCloseTo(110);});
test('stale future and missing quote never invent profit; unknown fees unavailable',()=>{const now=Date.now(),rows=[fill('1','1','10')];for(const t of [now-61000,now+6000,null])expect(purchasePerformance(rows,20,t,now)[0].pnl).toBeNull();expect(purchasePerformance([fill('1','1','10',{fee:'-1',feeCcy:'OKB'})],20,now,now)[0].pnl).toBeNull();});
test('order grouping joins partial fills but keeps quote currencies distinct and excludes sales',()=>{const now=Date.now(),rows=[fill('1','1','10',{orderId:'same'}),fill('2','3','20',{orderId:'same'}),fill('3','1','25',{side:'sell'}),fill('4','1','30',{orderId:'same',instId:'ETH-EUR'})];const result=purchasePerformance(rows,40,now,now,'order');expect(result).toHaveLength(2);const g=result.find(x=>x.quote==='USDC');expect(g.count).toBe(2);expect(g.average).toBe(17.5);});
