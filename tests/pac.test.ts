import {test,expect} from 'bun:test';
import {pacAnalysis} from '../dashboard/pac';
const day=86400000,h=day/6,now=Date.UTC(2026,11,15,8,2);
function series(prices:number[],step:number){
 return prices.map((p,i)=>[Math.floor(now/step)*step-(prices.length-i)*step,p,p+.1,p-.1,p,0,0,0,'1']);
}
const days=series(Array.from({length:200},(_,i)=>105+i%9),day);
const analyze=(p:number,seq:number[],m:any=null,t=now,history=days)=>pacAnalysis({instId:'BTC-EUR',askPx:p,bidPx:p-.1,ts:t},history,series([110,109,108,107,106,...seq],h),m,now);
test('low price during a continuing fall takes priority over cheapness',()=>{
 expect(analyze(90,[99,98,95]).verdict).toBe('fall');
 expect(analyze(90,[94,95,96]).verdict).toBe('fall');
});
test('rebound requires two rising closes, higher low and recovery from floor',()=>{
 expect(analyze(97,[94,95,96]).verdict).toBe('good');
 expect(analyze(97,[96,94,96]).verdict).toBe('wait');
 expect(analyze(97,[94,95,96],{timestamp:now/1000,value:'82'}).verdict).toBe('wait');
 expect(analyze(97,[94,95,96],{timestamp:now/1000-200000,value:'82'}).fear).toBeNull();
});
test('stale or future quote, missing candle and incomplete series suspend judgment',()=>{
 for(const t of [now-61000,now+6000])expect(()=>analyze(97,[94,95,96],null,t)).toThrow();
 expect(()=>analyze(97,[94,95,96],null,now,days.filter((_,i)=>i!==180))).toThrow();
 expect(()=>analyze(97,[94,95,96],null,now,days.slice(-60))).toThrow();
});
test('a steady historic decline produces lower prices three days later and vetoes a rebound',()=>{
 const v=analyze(97,[94,95,96],{timestamp:now/1000,value:'40'},now,series(Array.from({length:200},(_,i)=>310-i),day));
 expect(v.stats.n).toBeGreaterThan(10);expect(v.stats.down).toBe(v.stats.n);expect(v.weak).toBe(true);expect(v.verdict).toBe('wait');
});
test('current unfinished daily candles do not change statistics',()=>{
 const extra=[...days,[Math.floor(now/day)*day,1,1,1,1,0,0,0,'0']];
 expect(analyze(97,[94,95,96],null,now,extra)).toEqual(analyze(97,[94,95,96]));
});
