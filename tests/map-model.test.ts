import {test,expect} from 'bun:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../dashboard/public/map-model.js',import.meta.url),'utf8');
const {lumeMap,lumeFrame}=new Function(source+';return {lumeMap,lumeFrame}')();
const rows=Array.from({length:60},(_,i)=>{const p=100+Math.sin(i*.7)*8;return {ts:i*3600000,open:p,close:p+.2,high:p+1,low:p-1,volume:10};});
test('map orders nearest zones, preserves ranges and counts separated contacts',()=>{
 const m=lumeMap({market:{bid:100,candles:rows}});expect(m.error).toBeNull();expect(m.support.length).toBeGreaterThan(0);expect(m.resistance.length).toBeGreaterThan(0);
 for(const l of m.levels){expect(l.low).toBeLessThan(l.high);expect(l.touches).toBeGreaterThan(0);expect(l.touches).toBeLessThan(21);expect(l.distance).toBeCloseTo(l.price-100);}
 expect(m.support.every(l=>l.high<100)).toBe(true);expect(m.resistance.every(l=>l.low>100)).toBe(true);
});
test('breakout never invents resistance above an all-time sample high',()=>{const m=lumeMap({market:{bid:150,candles:rows}});expect(m.resistance).toHaveLength(0);expect(m.support.length).toBeGreaterThan(0);});
test('flat prices create one current zone, not artificial opposing signals',()=>{const m=lumeMap({market:{bid:100,candles:rows.map(r=>({...r,open:100,close:100,high:100,low:100}))}});expect(m.current).toHaveLength(1);expect(m.levels).toHaveLength(1);expect(m.current[0].touches).toBe(1);});
test('rejects invalid prices and incomplete input',()=>{for(const bid of [0,NaN,Infinity])expect(lumeMap({market:{bid,candles:rows}}).error).toBeTruthy();expect(lumeMap({market:{bid:100,candles:rows.slice(0,2)}}).error).toBeTruthy();expect(lumeMap({market:{bid:100,candles:rows.map(r=>({...r,high:'bad'}))}}).error).toBeTruthy();});
test('timeframe context rejects stale and future candles',()=>{const now=60*3600000;expect(lumeFrame(rows,3600000,now)).toMatch(/media/);expect(lumeFrame(rows,3600000,now+7200000)).toBe('Dati da aggiornare');expect(lumeFrame(rows,3600000,now-1)).toBe('Dati da aggiornare');});
test('browser enhancement parses without build dependencies',()=>{new Function(readFileSync(new URL('../dashboard/public/understand.js',import.meta.url),'utf8'));});
const {lumeLadder,lumeTickPrice}=new Function(source+';return {lumeLadder,lumeTickPrice}')();
test('a drop or rally reclassifies crossed zones and keeps nearest three on each side',()=>{
 const zones=[60,70,80,90,100,110,120,130,140].map(price=>({price,low:price-1,high:price+1}));
 const drop=lumeLadder(zones,85),rise=lumeLadder(zones,115);
 expect(drop.support.map(x=>x.price)).toEqual([80,70,60]);
 expect(drop.resistance.map(x=>x.price)).toEqual([90,100,110]);
 expect(rise.support.map(x=>x.price)).toEqual([110,100,90]);
 expect(rise.resistance.map(x=>x.price)).toEqual([120,130,140]);
 expect(lumeLadder(zones,99).current[0].price).toBe(100);
 expect(lumeLadder(zones,50).support).toHaveLength(0);
 expect(lumeLadder(zones,150).resistance).toHaveLength(0);
});
test('copy respects OKX tick and never rounds outside the zone',()=>{
 expect(lumeTickPrice({price:1.034,low:1,high:1.1},'0.05')).toBe('1.05');
 expect(lumeTickPrice({price:.00001234,low:.000012,high:.000013},'0.0000001')).toBe('0.0000123');
 expect(lumeTickPrice({price:1.034,low:1.03,high:1.04},'0.05')).toBeNull();
});
