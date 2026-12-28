import {test,expect} from 'bun:test';
import {readFileSync} from 'node:fs';
const source=readFileSync('dashboard/public/lume.js','utf8').split('// OUTLOOK_PURE_START')[1].split('// OUTLOOK_PURE_END')[0];
const signal=new Function(source+';return lumeSignal')();
const now=1800000000000;
function fixture(buy=80,sell=0){return {at:now,style:'daily',product:'spot',quote:'EUR',market:{ts:now,instId:'BTC-EUR',candles:[{ts:now-3600000}]},decision:{ready:true,profile:{buyThreshold:75,sellThreshold:75},contributions:[{buy,sell}]},confirmation:{allowed:true}};}
test('single weighted signal: buy, sell, conflict and insufficient evidence',()=>{expect(signal(fixture(),now).action).toBe('BUY');expect(signal(fixture(0,80),now).action).toBe('SELL');expect(signal(fixture(50,50),now).score).toBe(50);expect(signal(fixture(60,0),now).action).toBe('HOLD');});
test('stale data removes needle; daily missing confirmation never buys',()=>{expect(signal(fixture(),now+61000).score).toBeNull();const d=fixture();d.confirmation.allowed=false;expect(signal(d,now).action).toBe('HOLD');});
test('matching fresh AI contradiction neutralizes; expired or other pair never votes',()=>{const d:any=fixture();d.ai={latest:{style:'daily',expiresAt:now+10000,assets:[{instId:'BTC-EUR',action:'SELL'}]}};expect(signal(d,now).action).toBe('HOLD');d.ai.latest.expiresAt=now-1;expect(signal(d,now).action).toBe('BUY');d.ai.latest.expiresAt=now+10000;d.ai.latest.assets[0].instId='ETH-EUR';expect(signal(d,now).action).toBe('BUY');});
test('long term uses closed 4H bars, no daily confirmation requirement',()=>{const d:any=fixture();d.style='selective';d.market.candles[0].ts=now-14400000;d.confirmation=null;expect(signal(d,now).action).toBe('BUY');d.market.candles[0].ts=now;expect(signal(d,now).score).toBeNull();});
