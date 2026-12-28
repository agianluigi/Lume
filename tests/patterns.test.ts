import {test,expect} from 'bun:test';
import {scanPatterns} from '../src/patterns';
import {evaluate,DEFAULT_PROFILE,validateProfile} from '../src/decision-model';
import {proposals} from '../src/strategy';
import {readConfig} from '../src/config';
import {fill,initial} from '../src/ledger';
import type {Market} from '../src/types';
const now=Date.UTC(2026,10,14,12),bar=3600000;
function market():Market{return {instId:'BTC-EUR',asset:'BTC',bid:'160',ask:'160.01',min:'0.000001',step:'0.000001',barMs:bar,ts:now,candles:Array.from({length:60},(_,i)=>({ts:now-(60-i)*bar,open:String(100+i-.2),close:String(100+i),high:String(102+i),low:String(98+i),volume:'100'}))};}
test('real strategy HOLD without pattern, BUY after confirmed breakout; zero weight removes its vote',async()=>{
 const m=market(),c=await readConfig(true);c.decisionProfile=structuredClone(DEFAULT_PROFILE);
 expect(evaluate(m,c.decisionProfile,now).buy).toBe(60);expect(proposals(c,[m],initial(c),now)).toHaveLength(0);
 Object.assign(m.candles[59],{open:'159',close:'163',high:'165',low:'158'});
 expect(evaluate(m,c.decisionProfile,now).buy).toBe(80);expect(proposals(c,[m],initial(c),now)[0].side).toBe('buy');
 const alternate={...DEFAULT_PROFILE,weights:{trend:35,momentum:25,candles:40,chart:0}};
 expect(evaluate(m,alternate,now).decision).toBe('HOLD');
});
test('missing OHLC, broken sequence, stale bars and future close cannot vote',()=>{
 for(const mutate of [(m:Market)=>{delete m.candles[4].open;},(m:Market)=>{m.candles[4].ts+=1;},(m:Market)=>{m.candles.forEach(x=>x.ts-=bar*4);},(m:Market)=>{m.candles[59].ts=now;}]){
 const m=market();mutate(m);const d=evaluate(m,DEFAULT_PROFILE,now);expect(d.ready).toBe(false);expect(d.buy).toBe(0);expect(d.decision).toBe('HOLD');}
});
test('hammer requires later close confirmation; invalidation wins within ambiguous OHLC bar',()=>{
 const m=market();Object.assign(m.candles[55],{open:'151',close:'150',high:'152',low:'149'});Object.assign(m.candles[56],{open:'149',close:'150',high:'150.2',low:'146'});
 const at=m.candles[56].ts+bar;
 const h=scanPatterns(m,at).found.find(p=>p.name==='Hammer'&&p.end===56)!;
 expect(h.status).toBe('candidate');expect(h.active).toBe(false);
 Object.assign(m.candles[57],{open:'150',close:'152',high:'153',low:'148'});
 expect(scanPatterns(m,m.candles[57].ts+bar).found.find(p=>p.id===h.id)?.active).toBe(true);
 Object.assign(m.candles[57],{low:'145'});
 const invalid=scanPatterns(m,now).found.find(p=>p.id===h.id)!;expect(invalid.status).toBe('invalidated');expect(invalid.active).toBe(false);
});
test('scan as-of is identical after future candles are modified',()=>{
 const m=market(),at=m.candles[54].ts+bar,first=scanPatterns(m,at);
 m.candles.slice(55).forEach(x=>Object.assign(x,{open:'1000',high:'1100',low:'1',close:'1000'}));
 expect(scanPatterns(m,at)).toEqual(first);
});
test('bearish pattern causes actual SELL; protective stop still wins with unavailable pattern data',async()=>{
 const m=market();m.candles=m.candles.map((x,i)=>({...x,open:String(201-i),close:String(200-i),high:String(202-i),low:String(198-i)}));
 Object.assign(m.candles[59],{open:'141',close:'137',high:'142',low:'135'});
 m.bid='137';m.ask='137.01';const c=await readConfig(true);c.decisionProfile=structuredClone(DEFAULT_PROFILE);const p=initial(c);
 fill(p,c,{instId:m.instId,side:'buy',qty:'0.05',signal:'fixture',reason:'fixture'},'137','0.05','0',now);
 expect(evaluate(m,DEFAULT_PROFILE,now).sell).toBe(80);expect(proposals(c,[m],p,now)[0].reason).toContain('SELL');
 delete m.candles[5].open;m.bid='120';expect(proposals(c,[m],p,now)[0].reason).toContain('stop');
});
test('profile validation and position profile immutability',async()=>{
 expect(()=>validateProfile({...DEFAULT_PROFILE,weights:{...DEFAULT_PROFILE.weights,chart:-1}})).toThrow();
 expect(()=>validateProfile({...DEFAULT_PROFILE,buyThreshold:NaN})).toThrow();
 const c=await readConfig(true);c.decisionProfile=structuredClone(DEFAULT_PROFILE);const p=initial(c);
 fill(p,c,{instId:'BTC-EUR',side:'buy',qty:'0.05',signal:'fixture',reason:'fixture'},'137','0.05','0',now);
 c.decisionProfile.weights.chart=0;expect(p.positions['BTC-EUR'].decisionProfile?.weights.chart).toBe(20);
});
test('double top cannot be recognized until two bars close after second pivot',()=>{
 const m=market();m.candles.forEach(x=>Object.assign(x,{open:'100',close:'100',high:'101',low:'99'}));
 for(const i of [48,54])Object.assign(m.candles[i],{open:'104',close:'104',high:'106',low:'103'});
 const early=scanPatterns(m,m.candles[55].ts+bar);expect(early.found.some(p=>p.name==='Doppio massimo'&&p.end===54)).toBe(false);
 const known=scanPatterns(m,m.candles[56].ts+bar).found.find(p=>p.name==='Doppio massimo'&&p.end===54)!;
 expect(known.status).toBe('candidate');expect(known.knownAt).toBe(m.candles[56].ts+bar);
 Object.assign(m.candles[57],{open:'100',close:'97',high:'101',low:'96'});
 expect(scanPatterns(m,now).found.find(p=>p.id===known.id)?.active).toBe(true);
});
