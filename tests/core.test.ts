import { test,expect } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/store';
import { readConfig,fixtureRisk,validate } from '../src/config';
import { markets } from '../src/market';
import { simulate } from '../src/engine';
import { dec,fmt } from '../src/money';
import { rejection } from '../src/risk';
import { initial,fill } from '../src/ledger';
import { acquire } from '../src/lease';
import { rome } from '../src/calendar';
import { proposals } from '../src/strategy';
import { external } from '../src/external';
import { OKX } from '../src/okx';
import { backtest } from '../src/backtest';
import { analyses } from '../src/analysis';
import type { Proposal } from '../src/types';
const db=()=>new Store(join(mkdtempSync(join(tmpdir(),'crypto-agent-')),'agent.sqlite'));
async function fixture() {const c=await readConfig(true);const now=Date.now();return {c,now,items:(await markets(c,now)).items};}
const buy=(signal='s',asset='BTC',qty='0.09'):Proposal=>({instId:asset+'-EUR',side:'buy',qty,signal,reason:'fixture'});

test('operative AI gate is enforced by simulator without suppressing protective exits',async()=>{const {c,now,items}=await fixture(),s=db();try{
 s.put('aiPolicy','confirm-entry-v1');expect(simulate(s,c,items,'ai-block',now,[],[buy()]).orders.length).toBe(0);
 const p=initial(c);fill(p,c,buy(),'100','0.09','0',now);s.put('portfolio',p);items[0].bid='90';items[0].ask='90.01';
 const r=simulate(s,c,items,'ai-stop',now);expect(r.orders.length).toBe(1);expect((r.orders[0] as any).side).toBe('sell');
 }finally{s.close();}});

test('OKX execution path cannot submit a rule BUY without required AI confirmation',async()=>{
 const {c,now,items}=await fixture();c.mode='demo';for(const m of items)m.tick='0.01';
 process.env.OKX_DEMO_API_KEY='test-only';process.env.OKX_DEMO_SECRET='test-only';process.env.OKX_DEMO_PASSPHRASE='test-only';
 const original=OKX.prototype.request;let sends=0;
 OKX.prototype.request=async function(method,path){if(path.includes('/account/config'))return [{uid:'fake',acctLv:'1'}];if(path.includes('/account/balance'))return [{details:[{ccy:'EUR',availBal:'100',cashBal:'100'}]}];if(path.includes('orders-pending'))return [];if(method==='POST'){sends++;return [{sCode:'0'}];}return [];};
 const s=db();try{s.put('aiPolicy','confirm-entry-v1');const r=await external(s,c,items,'ai-no-send',now,true);expect(sends).toBe(0);expect(r.orders.length).toBe(0);expect(r.messages.join(' ')).toContain('filtro IA');}finally{s.close();OKX.prototype.request=original;}
});
test('decimal exact arithmetic and invalid precision',()=>{expect(fmt(dec('0.1')+dec('0.2'))).toBe('0.3');expect(()=>dec('1e3')).toThrow();expect(()=>dec('0.0000000000001')).toThrow();});
test('same slot and same signal cannot buy twice',async()=>{
  const {c,now,items}=await fixture(),s=db();
  try {const a=simulate(s,c,items,'run1',now,[],[buy()]);const b=simulate(s,c,items,'run1',now,[],[buy()]);const d=simulate(s,c,items,'run2',now,[],[buy()]);expect(a.orders.length).toBe(1);expect(b).toEqual(a);expect(d.orders.length).toBe(0);expect(s.db.query('SELECT count(*) n FROM orders').get()).toEqual({n:1});}finally{s.close();}
});
test('crash rolls back fill and order together; retry creates one fill',async()=>{
  const {c,now,items}=await fixture(),s=db();try {
    expect(()=>simulate(s,c,items,'crash',now,[],[buy()],()=>{throw new Error('crash');})).toThrow();
    expect(s.get('portfolio')).toBeNull();expect(s.db.query('SELECT count(*) n FROM orders').get()).toEqual({n:0});
    expect(simulate(s,c,items,'crash',now,[],[buy()]).orders.length).toBe(1);
  }finally{s.close();}
});
test('aggregated portfolio caps apply to multiple proposals',async()=>{
  const {c,now,items}=await fixture();c.risk={...fixtureRisk,maxTotalBps:1500,maxAssetBps:1500};const s=db();try {const r=simulate(s,c,items,'aggregate',now,[],[buy('a'),buy('b','ETH')]);expect(r.orders.length).toBe(1);expect(r.messages.join(' ')).toContain('Esposizione totale');}finally{s.close();}
});
test('unknown instruments and oversizing rejected',async()=>{const {c,now,items}=await fixture(),p=initial(c);expect(rejection(c,p,items,buy('s','XYZ'),now,0)).toBe('Strumento non ammesso');expect(rejection(c,p,items,buy('s','BTC','0.4'),now,0)).toContain('Limite per ordine');});
test('stale prices and missing risk stop buys',async()=>{const {c,now,items}=await fixture(),p=initial(c);items[0].ts=now-61000;expect(rejection(c,p,items,buy(),now,0)).toContain('vecchio');items[0].ts=now;c.risk=null;expect(rejection(c,p,items,buy(),now,0)).toContain('mancante');});
test('configured loss stops new buys',async()=>{const {c,now,items}=await fixture(),p=initial(c);p.cash='80';expect(rejection(c,p,items,buy(),now,0)).toContain('perdita');});
test('protection triggers independently of entry strategy',async()=>{const {c,now,items}=await fixture(),p=initial(c);fill(p,c,buy(),'100','0.09','0.01',now);items[0].bid='90';items[0].ask='90.01';expect(proposals(c,items,p,now)[0].side).toBe('sell');expect(proposals(c,items,p,now)[0].reason).toContain('stop');});
test('round trip charges both fees with exact realized result',async()=>{const {c,now}=await fixture(),p=initial(c);fill(p,c,buy(),'100','0.09','0.01',now);fill(p,c,{...buy(),side:'sell'},'110','0.09','0.01',now);expect(p.cash).toBe('100.88');expect(p.realized).toBe('0.88');expect(p.fees).toBe('0.02');expect(p.positions).toEqual({});});
test('mode change preserves original position plan',async()=>{const {c,now}=await fixture(),p=initial(c);fill(p,c,buy(),'100','0.09','0',now);c.style='selective';fill(p,c,buy(),'100','0.01','0',now+1);expect(p.positions['BTC-EUR'].style).toBe('daily');expect(p.positions['BTC-EUR'].maxHoldHours).toBe(24);});
test('live lock is exclusive and owner releases it',()=>{const s=db();try {const release=acquire(s);expect(()=>acquire(s)).toThrow('già attivo');release();const next=acquire(s);next();}finally{s.close();}});
test('Rome DST and dates are explicit',()=>{expect(rome(Date.parse('2026-01-01T23:30:00Z')).date).toBe('2026-01-02');expect(rome(Date.parse('2026-07-01T12:00:00Z')).time).toBe('14:00');});
test('fake mode never fetches network',async()=>{const original=globalThis.fetch;globalThis.fetch=(()=>{throw new Error('network forbidden');}) as any;try {const c=await readConfig(true);expect((await markets(c)).items.length).toBe(5);}finally{globalThis.fetch=original;}});
test('invalid configuration cannot silently select live',async()=>{const {c}=await fixture();expect(()=>validate({...c,mode:'production' as any})).toThrow();expect(()=>validate({...c,host:'https://evil.example'})).toThrow();});
test('backtest is isolated, short data does not fabricate results',async()=>{const {c,items}=await fixture();const short=items.map(m=>({...m,candles:m.candles.slice(0,40)}));expect(backtest(c,short).finalEquity).toBeNull();const result=backtest(c,items);expect(result.trades).toBeGreaterThan(0);});
test('analysis registry separates unavailable sources from measurements',async()=>{const {items}=await fixture();const result=analyses(items);expect(result[0].analyses.length).toBe(25);expect(result[0].analyses[24].status).toBe('unavailable');expect(result[0].analyses[11].status).toBe('calculated');});
test('risk latch remains after price recovery',async()=>{const {c,items,now}=await fixture(),s=db();try{const p=initial(c);p.cash='80';s.put('portfolio',p);simulate(s,c,items,'loss',now,[],[]);expect(s.get('halted')).toBe(true);p.cash='100';s.put('portfolio',p);expect(simulate(s,c,items,'recovery',now,[],[buy()]).orders.length).toBe(0);}finally{s.close();}});
test('pause blocks entries while allowing protective exit',async()=>{const {c,items,now}=await fixture(),s=db();try{const p=initial(c);fill(p,c,buy(),'100','0.09','0',now);s.put('portfolio',p);s.put('paused',true);const r=simulate(s,c,items,'paused',now,[],[buy('new','ETH'),{...buy('exit'),side:'sell'}]);expect(r.orders.length).toBe(1);expect((r.orders[0] as any).side).toBe('sell');}finally{s.close();}});
for(const accountLevel of ['1','2']) test(`external cash order and stop on account level ${accountLevel} reconcile once`,async()=>{
  const {c,now,items}=await fixture();c.mode='demo';for(const m of items)m.tick='0.01';
  process.env.OKX_DEMO_API_KEY='test-only';process.env.OKX_DEMO_SECRET='test-only';process.env.OKX_DEMO_PASSPHRASE='test-only';
  const original=OKX.prototype.request;let sends=0,stop:any=null;
  OKX.prototype.request=async function(method,path,body:any){
    if(path.includes('/account/config'))return [{uid:'fake-user',acctLv:accountLevel}];
    if(path.includes('/account/balance'))return [{details:[{ccy:'EUR',availBal:'100',cashBal:'100'},{ccy:'BTC',cashBal:'1',availBal:'1'}]}];
    if(path.includes('orders-pending'))return [];
    if(path.includes('/trade/order-algo')){if(method==='POST'){expect(body.tdMode).toBe('cash');stop={...body,state:'live',algoId:'fixture-stop'};return [{sCode:'0',algoId:stop.algoId}];}return stop?[stop]:[];}
    if(method==='POST'){expect(body.tdMode).toBe('cash');expect(body.instId).toBe('BTC-EUR');sends++;return [{sCode:'0'}];}
    return [{state:'filled',accFillSz:'0.09',avgPx:'100',fee:'-0.01',feeCcy:'EUR'}];
  };
  const s=db();try {await external(s,c,items,'one',now,true);await external(s,c,items,'one',now,true);await external(s,c,items,'one',now,true);expect(sends).toBe(1);expect(stop?.tdMode).toBe('cash');expect(stop?.state).toBe('live');expect(s.get<any>('portfolio').cash).toBe('90.99');}finally{s.close();OKX.prototype.request=original;}
});

for(const accountLevel of ['3','4','',undefined]) test(`unsupported account level ${accountLevel} sends no orders`,async()=>{
 const {c,now,items}=await fixture();c.mode='demo';
 process.env.OKX_DEMO_API_KEY='test-only';process.env.OKX_DEMO_SECRET='test-only';process.env.OKX_DEMO_PASSPHRASE='test-only';
 const original=OKX.prototype.request;let writes=0;
 OKX.prototype.request=async function(method,path){if(method==='POST')writes++;if(path.includes('/account/config'))return [{uid:'fake',acctLv:accountLevel}];if(path.includes('/account/balance'))return [{details:[]}];return [];};
 const s=db();try{await expect(external(s,c,items,'unsupported',now,true)).rejects.toThrow('non compatibile');expect(writes).toBe(0);}finally{s.close();OKX.prototype.request=original;}
});
test('external timeout freezes intent rather than sending it again',async()=>{
  const {c,now,items}=await fixture();c.mode='demo';for(const m of items)m.tick='0.01';
  process.env.OKX_DEMO_API_KEY='test-only';process.env.OKX_DEMO_SECRET='test-only';process.env.OKX_DEMO_PASSPHRASE='test-only';
  const original=OKX.prototype.request;let sends=0;
  OKX.prototype.request=async function(method,path){
    if(path.includes('/account/config'))return [{uid:'fake',acctLv:'1'}];
    if(path.includes('/account/balance'))return [{details:[{ccy:'EUR',availBal:'100'}]}];
    if(path.includes('orders-pending'))return [];
    if(method==='POST')sends++;
    throw new Error('timeout');
  };
  const s=db();try {await external(s,c,items,'one',now,true);const second=await external(s,c,items,'two',now,true);expect(sends).toBe(1);expect(second.status).toBe('reconciliation_required');}finally{s.close();OKX.prototype.request=original;}
});
