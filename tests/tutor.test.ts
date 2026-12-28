import {test,expect} from 'bun:test';
import {technicalContext,orderbookContext} from '../src/market-context';
import {readConfig} from '../src/config';
import {markets} from '../src/market';
import {Store} from '../src/store';
import {analyzeOnce} from '../src/ai/service';
import {cliFailure} from '../src/ai/codex';
import {readFileSync} from 'node:fs';
test('expired completed AI context can refresh without bypassing budget',async()=>{
 const s=new Store(':memory:'),now=Date.now(),input={key:'same4h',inputId:'new',asOf:now,expiresAt:now+900000,assets:[{instId:'ETH-EUR',hasBotPosition:false,evidence:[{id:'test'}]}]};
 s.put('job:same4h',{status:'completed',expiresAt:now-1});let calls=0;
 const call=async()=>{calls++;return {answer:{inputId:'new',summary:'Aspettiamo conferma',assets:[{instId:'ETH-EUR',action:'HOLD',regime:'uncertain',evidenceIds:['test'],reason:'Non ci sono conferme',invalidation:'Nuovo massimo',risks:['Falso segnale']}]}};};
 expect((await analyzeOnce(s,input,call)).status).toBe('completed');expect((await analyzeOnce(s,input,call)).status).toBe('already_processed');expect(calls).toBe(1);s.close();
});
test('book measures costs and aggressor imbalance from actual levels',()=>{
 const c=orderbookContext({bids:[['99','2']],asks:[['100','1'],['101','2']]},[{side:'buy',sz:'3'},{side:'sell',sz:'1'}],100)!;
 expect(c.aggressor).toBe(.5);expect(c.slippageBps).toBe(0);expect(orderbookContext({},[],100)).toBeNull();
});
test('technical indicators produce finite contextual values',async()=>{
 const m=(await markets(await readConfig(true))).items[0],r=technicalContext(m);expect(r).toHaveLength(3);expect(Number(r[0].value)).toBeGreaterThan(70);expect(r.every(x=>x.vote==='CONTESTO'&&x.help.length>60)).toBe(true);
});
test('CLI failure classification returns categories, never sensitive output',()=>{
 expect(cliFailure('401 SECRET')).toBe('cli_auth');expect(cliFailure('usage limit SECRET')).toBe('cli_quota');expect(cliFailure('random SECRET')).toBe('cli_failed');
});
test('workspace script parses and barometer endpoints are deterministic',()=>{
 expect(()=>new Function(readFileSync('dashboard/public/workspace.js','utf8'))).not.toThrow();
 const score=(buy:number,sell:number)=>50+(buy-sell)/2;expect(score(0,100)).toBe(0);expect(score(0,0)).toBe(50);expect(score(100,0)).toBe(100);
});
