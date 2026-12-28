import {test,expect} from 'bun:test';
import {readFileSync} from 'node:fs';
const js=readFileSync('dashboard/public/workspace.js','utf8');
const check=new Function(js.slice(js.indexOf('function signalWarning'),js.indexOf('async function refreshTutor'))+'return pacCrossCheck')();
const now=Date.now(),barMs=14400000,instId='BTC-EUR',style='selective';
const d={instId,at:now,ready:true,buy:0,sell:65,decision:'HOLD',profile:{buyThreshold:75,sellThreshold:75}};
function sample():any{return {available:true,mode:'live',effectiveStyle:style,snapshotAt:new Date(now).toISOString(),
 assets:[{instId,ts:now,barMs,candles:[{ts:now-barMs-5000}]}],health:{ok:false,issues:['cycle_failed','reconciliation_required']},last:{status:'reconciliation_required'},
 decisionSnapshot:{style,assets:[{...d,instId:'ETH-EUR',decision:'SELL'},{...d}]},
 ai:{latest:{style,at:now,expiresAt:now+1000,assets:[{instId,action:'SELL'}]}}};}
test('uses BTC score, ignores expired opinion, HOLD stays neutral',()=>{
 const s=sample(),r=check(s,'good',now+1000);expect(r.score).toBe(17.5);expect(r.verdict).toBe('good');expect(r.ai).toBeNull();
});
test('fresh SELL can only temper favorable PAC signals',()=>{
 for(const v of ['great','good','fall','regular','wait','high'])expect(check(sample(),v,now).verdict).toBe(['great','good'].includes(v)?'conflict':v);
});
test('switching horizon and other assets invalidate the opinion',()=>{
 const s=sample();s.ai.latest.style='daily';expect(check(s,'great',now).verdict).toBe('great');
 s.ai.latest.style=style;s.ai.latest.assets[0].instId='ETH-EUR';expect(check(s,'great',now).ai).toBeNull();
 s.effectiveStyle='daily';expect(check(s,'good',now).d).toBeUndefined();
});
test('sell threshold vetoes positive signal even without AI and BUY never overrides a fall',()=>{
 const s=sample();delete s.ai;s.decisionSnapshot.assets[1].sell=75;expect(check(s,'good',now).verdict).toBe('conflict');
 Object.assign(s.decisionSnapshot.assets[1],{decision:'BUY',buy:90,sell:0});expect(check(s,'fall',now).verdict).toBe('fall');
});
test('public PAC stays independent of synthetic, missing and stale data',()=>{
 for(const s of [null,{...sample(),mode:'fake'},{...sample(),assets:[]}])expect(check(s,'good',now).verdict).toBe('good');
 expect(check(sample(),'good',now+120001).d).toBeUndefined();
});
