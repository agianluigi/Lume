import {test,expect} from 'bun:test';
import {markets} from '../src/market';
import {readConfig} from '../src/config';
test('Daily requests closed 1H candles; selective requests closed 4H candles',async()=>{
 const original=globalThis.fetch,requested:string[]=[];
 globalThis.fetch=(async(input:any)=>{const u=new URL(String(input));let data:any[]=[];
  if(u.pathname.includes('instruments'))data=[{instId:'BTC-EUR',state:'live',lotSz:'0.000001',tickSz:'0.01',minSz:'0.000001'}];
  if(u.pathname.includes('ticker'))data=[{bidPx:'100',askPx:'101',ts:String(Date.now())}];
  if(u.pathname.includes('candles')){requested.push(u.searchParams.get('bar')!);data=[['1000','100','101','99','100','10','0','0','1'],['2000','100','101','99','100','10','0','0','0']];}
  return Response.json({code:'0',data});
 }) as any;
 try{const c=await readConfig();c.mode='paper';c.style='daily';const daily=await markets(c);c.style='selective';const selective=await markets(c);
  expect(requested).toEqual(['1H','4H','15m','4H']);expect(daily.items[0].barMs).toBe(3600000);expect(selective.items[0].barMs).toBe(14400000);expect(selective.items[0].candles).toHaveLength(1);
  expect(daily.items[0].entryFrames?.context).toHaveLength(1);expect(daily.items[0].entryFrames?.timing).toHaveLength(1);expect(selective.items[0].entryFrames).toBeUndefined();
 }finally{globalThis.fetch=original;}
});
