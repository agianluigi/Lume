import {test,expect} from 'bun:test';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../src/store';
import {buildInput} from '../src/ai/input';
import {validateAnswer} from '../src/ai/contract';
import {safeEnvironment,codexArgs,runProcess} from '../src/ai/codex';
import {analyzeOnce} from '../src/ai/service';
import {readConfig} from '../src/config';
import {rome} from '../src/calendar';
import {markets} from '../src/market';
import {evaluate,DEFAULT_PROFILE} from '../src/decision-model';
async function fixture(){const c=await readConfig(true),now=Date.now(),m=await markets(c,now);const input=buildInput({receivedAt:new Date(now).toISOString(),items:m.items,secret:'SECRET'},{at:now,style:'daily',assets:m.items.map(x=>evaluate(x,DEFAULT_PROFILE,now))},{positions:{},secret:'SECRET'},now);const answer={inputId:input.inputId,summary:'Osservazione',assets:input.assets.map((a:any)=>({instId:a.instId,action:'HOLD',regime:'uncertain',evidenceIds:['ohlcv'],reason:'Conferma assente',invalidation:'Nuova candela',risks:['Campione breve']}))};return {input,answer};}
test('AI input is allowlisted and stale input fails closed',async()=>{const {input}=await fixture();expect(JSON.stringify(input)).not.toContain('SECRET');expect(JSON.stringify(input)).not.toContain('personalBTC');expect(input.assets.length).toBe(5);expect(()=>buildInput({receivedAt:new Date(0).toISOString()},null,null)).toThrow('stale_input');});
test('AI response rejects missing/duplicate instruments, invented evidence and unowned SELL',async()=>{
 const {input,answer}=await fixture();expect(validateAnswer(answer,input)).toEqual(answer);
 for(const mutate of [(a:any)=>a.assets.pop(),(a:any)=>a.assets[1].instId=a.assets[0].instId,(a:any)=>a.assets[0].evidenceIds=['invented'],(a:any)=>a.assets[0].action='SELL',(a:any)=>a.assets[0].qty=-1]){const bad=structuredClone(answer);mutate(bad);expect(()=>validateAnswer(bad,input)).toThrow();}
 expect(()=>validateAnswer(answer,input,input.expiresAt+1)).toThrow('expired');
});
test('CLI environment does not inherit broker or notification credentials',()=>{const env=safeEnvironment({PATH:'ok',OKX_API_KEY:'SECRET',OKX_SECRET:'SECRET',TELEGRAM_BOT_TOKEN:'SECRET',OPENAI_API_KEY:'SECRET'});expect(env).toEqual({PATH:'ok'});const args=codexArgs('isolated');expect(args).toContain('read-only');expect(args).toContain('--ignore-user-config');expect(args).toContain('shell_tool');expect(args).not.toContain('--dangerously-bypass-approvals-and-sandbox');});
test('AI persisted jobs deduplicate across reopen and cannot create orders',async()=>{
 const {input,answer}=await fixture();const file=join(mkdtempSync(join(tmpdir(),'orbit-ai-')),'ai.sqlite');let s=new Store(file),calls=0;const call=async()=>{calls++;return {answer};};
 expect((await analyzeOnce(s,input,call)).status).toBe('completed');s.close();s=new Store(file);
 expect((await analyzeOnce(s,input,call)).status).toBe('already_processed');expect(calls).toBe(1);expect(s.db.query('SELECT count(*) n FROM orders').get()).toEqual({n:0});s.close();
});
test('AI timeout becomes recorded failure, not a retry or an order',async()=>{const {input}=await fixture();const s=new Store(':memory:');const result=await analyzeOnce(s,input,async()=>{throw new Error('timeout');});expect(result.status).toBe('failed');expect(s.get<any>('current').error).toBe('timeout');expect((await analyzeOnce(s,input,async()=>{throw new Error('must not call');})).status).toBe('already_processed');s.close();});
test('AI daily budget and cooldown prevent invocations',async()=>{const {input,answer}=await fixture(),s=new Store(':memory:');await analyzeOnce(s,input,async()=>({answer}));const another={...input,key:'different'};expect((await analyzeOnce(s,another,async()=>{throw new Error('must not call');})).status).toBe('cooldown');s.close();});
test('real subprocess timeout terminates child without blocking indefinitely',async()=>{const dir=mkdtempSync(join(tmpdir(),'orbit-ai-timeout-'));const start=Date.now();await expect(runProcess(process.execPath,['-e','setInterval(()=>{},1000)'],dir,'',200)).rejects.toThrow('timeout');expect(Date.now()-start).toBeLessThan(5000);});
test('daily request cap and interrupted job are never bypassed',async()=>{const {input}=await fixture();const s=new Store(':memory:');s.put('attempts:'+rome(Date.now()).date,24);expect((await analyzeOnce(s,input,async()=>{throw new Error('must not run');})).status).toBe('daily_limit');s.put('job:'+input.key,{status:'running'});expect((await analyzeOnce(s,input,async()=>{throw new Error('must not run');})).status).toBe('already_processed');s.close();});
test('invalid JSON adapter failure and expired answer remain non-executable',async()=>{const {input,answer}=await fixture();const s=new Store(':memory:');const r=await analyzeOnce(s,input,async()=>{throw new Error('invalid_json');});expect(r.status).toBe('failed');expect(s.get<any>('current').error).toBe('invalid_json');expect(()=>validateAnswer(answer,{...input,expiresAt:Date.now()-1})).toThrow('expired');s.close();});
