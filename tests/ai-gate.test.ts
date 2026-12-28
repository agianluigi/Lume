import {test,expect} from 'bun:test';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../src/store';
import {readConfig} from '../src/config';
import {markets} from '../src/market';
import {DEFAULT_PROFILE,evaluate} from '../src/decision-model';
import {buildInput} from '../src/ai/input';
import {filterEntries} from '../src/ai/gate';
import {initial} from '../src/ledger';
async function setup(){
 const root=mkdtempSync(join(tmpdir(),'orbit-gate-')),s=new Store(':memory:'),ai=new Store(join(root,'state/ai-fake/agent.sqlite'));
 const c=await readConfig(true),now=Date.now(),m=await markets(c,now),p=initial(c);
 const snapshot={receivedAt:new Date(now).toISOString(),items:m.items},decisions={at:now,style:c.style,assets:m.items.map(x=>evaluate(x,DEFAULT_PROFILE,now))};
 s.put('marketSnapshot',snapshot);s.put('decisionSnapshot',decisions);s.put('aiPolicy','confirm-entry-v1');
 const input=buildInput(snapshot,decisions,p,now),answer={inputId:input.inputId,summary:'Test',assets:input.assets.map((a:any)=>({instId:a.instId,action:'BUY',regime:'trend',evidenceIds:['ohlcv'],reason:'Test',invalidation:'Nuova candela',risks:['Test']}))};
 const record={status:'completed',inputId:input.inputId,expiresAt:input.expiresAt,input,answer};ai.put('latest',record);
 const buy:any={instId:'BTC-EUR',side:'buy',qty:'0.0001',reason:'rules',signal:'entry'},sell:any={instId:'ETH-EUR',side:'sell',qty:'1',reason:'stop',signal:'stop'};
 return {s,ai,c,p,root,now,record,snapshot,decisions,buy,sell,run:(time=now)=>filterEntries(s,c,p,[{...buy},{...sell}],time,[],root)};
}
test('operative AI permits confirmed rule BUY and preserves exits',async()=>{const h=await setup();try{const r=h.run();expect(r.length).toBe(2);expect(r[0].reason).toContain(h.record.inputId);expect(r[1]).toEqual(h.sell);}finally{h.s.close();h.ai.close();}});
test('HOLD, invalid schema, missing result and expiration block entries only',async()=>{const h=await setup();try{
 const hold=structuredClone(h.record);hold.answer.assets[0].action='HOLD';h.ai.put('latest',hold);expect(h.run()).toEqual([h.sell]);
 const bad=structuredClone(h.record);bad.answer.assets[0].qty=-1;h.ai.put('latest',bad);expect(h.run()).toEqual([h.sell]);
 h.ai.put('latest',null);expect(h.run()).toEqual([h.sell]);
 h.ai.put('latest',h.record);expect(h.run(h.record.expiresAt+1)).toEqual([h.sell]);
 }finally{h.s.close();h.ai.close();}});
test('profile, candles, style and position changes invalidate confirmation',async()=>{const h=await setup();try{
 const d=structuredClone(h.decisions);d.assets[0].profile.version='changed';h.s.put('decisionSnapshot',d);expect(h.run()).toEqual([h.sell]);h.s.put('decisionSnapshot',h.decisions);
 const m=structuredClone(h.snapshot);m.items[0].candles.at(-1).close='1';h.s.put('marketSnapshot',m);expect(h.run()).toEqual([h.sell]);h.s.put('marketSnapshot',h.snapshot);
 h.c.style='selective';expect(h.run()).toEqual([h.sell]);h.c.style='daily';
 h.p.positions['BTC-EUR']={qty:'1'} as any;expect(h.run()).toEqual([h.sell]);
 }finally{h.s.close();h.ai.close();}});
test('unavailable archive fails closed; no AI BUY creates an unsolicited order',async()=>{const h=await setup();try{expect(filterEntries(h.s,h.c,h.p,[h.buy,h.sell],h.now,[],join(h.root,'missing'))).toEqual([h.sell]);expect(filterEntries(h.s,h.c,h.p,[],h.now,[],h.root)).toEqual([]);}finally{h.s.close();h.ai.close();}});
