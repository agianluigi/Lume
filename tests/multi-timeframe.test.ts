import {test,expect} from 'bun:test';
import {entryConfirmation} from '../src/multi-timeframe';
import {proposals} from '../src/strategy';
import {readConfig} from '../src/config';
import {evaluate,DEFAULT_PROFILE} from '../src/decision-model';
import {initial} from '../src/ledger';
import {buildInput} from '../src/ai/input';
import type {Market} from '../src/types';
const now=Math.floor(Date.now()/14400000)*14400000+300000;
function bars(barMs:number,down=false){return Array.from({length:60},(_,i)=>{const close=down?200-i:100+i;return {ts:Math.floor(now/barMs)*barMs-(60-i)*barMs,open:String(close-.3),high:String(close+.2),low:String(close-.5),close:String(close),volume:'100'};});}
function market():Market{return {instId:'BTC-EUR',asset:'BTC',bid:'159',ask:'159.01',ts:now,step:'0.000001',min:'0.000001',tick:'0.01',barMs:3600000,candles:bars(3600000),entryFrames:{context:bars(14400000),timing:bars(900000)}};}
test('Daily BUY needs hourly score plus valid 4H context and 15m entry, without extra points',async()=>{
 const c=await readConfig(true);c.dailyMultiFrame=true;c.decisionProfile=DEFAULT_PROFILE;const m=market(),p=initial(c),score=evaluate(m,DEFAULT_PROFILE,now);
 expect(score.decision).toBe('BUY');expect(entryConfirmation(m,now).allowed).toBe(true);expect(proposals(c,[m],p,now).some(o=>o.side==='buy')).toBe(true);
 m.entryFrames!.context=bars(14400000,true);expect(entryConfirmation(m,now).allowed).toBe(false);expect(proposals(c,[m],p,now)).toHaveLength(0);expect(evaluate(m,DEFAULT_PROFILE,now).buy).toBe(score.buy);
});
test('Missing, stale and declining timing candles block entries; future candles cannot vote',()=>{
 const m=market();m.entryFrames!.timing=[];expect(entryConfirmation(m,now).allowed).toBe(false);
 m.entryFrames!.timing=bars(900000).map(c=>({...c,ts:c.ts-3600000}));expect(entryConfirmation(m,now).allowed).toBe(false);
 m.entryFrames!.timing=bars(900000,true);expect(entryConfirmation(m,now).allowed).toBe(false);
 m.entryFrames!.timing=bars(900000);const before=entryConfirmation(m,now);m.entryFrames!.timing.push({...m.entryFrames!.timing.at(-1)!,ts:now+900000,close:'1'});expect(entryConfirmation(m,now)).toEqual(before);
});
test('Daily filters never suppress protection or change selective strategy',async()=>{
 const c=await readConfig(true);c.dailyMultiFrame=true;c.decisionProfile=DEFAULT_PROFILE;const m=market(),p=initial(c);delete m.entryFrames;
 p.positions[m.instId]={instId:m.instId,qty:'0.01',cost:'2',opened:now-3600000,style:'daily',stopBps:500,takeProfitBps:1000,maxHoldHours:24};
 expect(proposals(c,[m],p,now)[0].side).toBe('sell');c.style='selective';expect(proposals(c,[m],initial(c),now).some(o=>o.side==='buy')).toBe(true);
});
test('AI receives all three frames; new 15m candle invalidates old context key',()=>{
 const m=market(),p={positions:{}},snapshot={receivedAt:new Date(now).toISOString(),items:[m]};
 const decisions=()=>({at:now,style:'daily',assets:[{...evaluate(m,DEFAULT_PROFILE,now),entryConfirmation:entryConfirmation(m,now)}]});
 const input=buildInput(snapshot,decisions(),p,now);expect(input.assets[0].evidence.map((e:any)=>e.id)).toContain('ohlcv_context');expect(input.assets[0].evidence.map((e:any)=>e.id)).toContain('ohlcv_timing');expect(input.expiresAt).toBe(Math.floor(now/900000)*900000+900000);
 m.entryFrames!.timing[59].volume='200';expect(buildInput(snapshot,decisions(),p,now).key).not.toBe(input.key);
});
