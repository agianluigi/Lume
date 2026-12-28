import {test,expect} from 'bun:test';
import {suggestConditions,metricHelp,deskData} from '../dashboard/desk';
import {readConfig} from '../src/config';
import {markets} from '../src/market';
import {Store} from '../src/store';
import {simulate} from '../src/engine';
import {external} from '../src/external';
import {OKX} from '../src/okx';
import {readFileSync} from 'node:fs';

test('assisted mode records analysis without executing synthetic buy or sell',async()=>{
 const c=await readConfig(true),now=Date.now(),items=(await markets(c,now)).items,s=new Store(':memory:');
 try{s.put('executionPolicy','assisted');const result=simulate(s,c,items,'manual-only',now,[],[{instId:'ETH-EUR',side:'buy',qty:'0.09',signal:'buy',reason:'test'}]);expect(result.orders).toHaveLength(0);expect(result.messages.join(' ')).toContain('assistito');}finally{s.close();}
});
test('live execution path in assisted mode cannot submit entries',async()=>{
 const c=await readConfig(true);c.mode='demo';const now=Date.now(),items=(await markets({...c,mode:'fake'},now)).items,s=new Store(':memory:');
 const original=OKX.prototype.request;let posts=0;
 process.env.OKX_DEMO_API_KEY='fake';process.env.OKX_DEMO_SECRET='fake';process.env.OKX_DEMO_PASSPHRASE='fake';
 OKX.prototype.request=async function(method,path){if(method==='POST'){posts++;throw new Error('Unexpected write');}if(path.includes('/account/config'))return [{uid:'test',acctLv:'2'}];if(path.includes('/account/balance'))return [{details:[{ccy:'EUR',availBal:'100',cashBal:'100'}]}];return [];};
 try{s.put('executionPolicy','assisted');await external(s,c,items,'assisted',now,true);expect(posts).toBe(0);expect(s.db.query('select count(*) n from orders').get()).toEqual({n:0});}finally{OKX.prototype.request=original;s.close();}
});
test('ATR proposal is bounded, explains its assumptions and uses closed data',async()=>{
 const m=(await markets(await readConfig(true))).items[0],s=suggestConditions(m);expect(s.stopPct).toBeGreaterThanOrEqual(.5);expect(s.stopPct).toBeLessThanOrEqual(5);expect(s.targetPct).toBeCloseTo(s.stopPct*2,1);expect(s.reason).toContain('non parametri ottimali');expect(()=>suggestConditions({...m,candles:[]})).toThrow();
});
test('all 25 metrics have a human-readable explanation',()=>{expect(metricHelp).toHaveLength(25);expect(metricHelp.every(s=>s.length>40)).toBe(true);});
test('desk rejects unsupported assets and quote injection before network',()=>{
 expect(()=>deskData('.','live','NOTREAL','EUR','spot','daily')).toThrow();expect(()=>deskData('.','live','ETH','../.env','spot','daily')).toThrow();
});
test('both browser scripts parse; desk contains no order submission endpoint',()=>{
 const app=readFileSync('dashboard/public/app.js','utf8'),desk=readFileSync('dashboard/public/desk.js','utf8');
 expect(()=>new Function(app)).not.toThrow();expect(()=>new Function(desk)).not.toThrow();
 expect(desk).not.toContain('/api/order');expect(desk).toContain('exchangeUrl');
});
