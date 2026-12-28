import {test,expect} from 'bun:test';
import {mkdtempSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../src/store';
import {analyzeOnce,LIMITS} from '../src/ai/service';
import {callCodex,runProcess} from '../src/ai/codex';
import {buildInput} from '../src/ai/input';
import {markets} from '../src/market';
import {readConfig} from '../src/config';
import {evaluate,DEFAULT_PROFILE} from '../src/decision-model';
for(const scenario of ['truncated','missing','negative','lowercase','timeout'])test('F4 fake codex exec '+scenario+' cannot authorize an order',async()=>{
 const c=await readConfig(true),now=Date.now(),data=await markets(c,now),dir=mkdtempSync(join(tmpdir(),'orbit-brain-fault-'));
 const input=buildInput({receivedAt:new Date(now).toISOString(),items:data.items},{at:now,style:'daily',assets:data.items.map(m=>evaluate(m,DEFAULT_PROFILE,now))},{positions:{}},now);
 const s=new Store(join(dir,'ai.sqlite')),start=Date.now();
 try{
  const result=await analyzeOnce(s,input,()=>callCodex(input,dir,LIMITS.timeoutMs,(_exe,args,cwd,text,timeout)=>runProcess(process.execPath,[resolve('tests/support/fake-codex.ts'),scenario,...args],cwd,text,timeout)));
  expect(result.status).toBe('failed');expect(s.get('latest')).toBeNull();expect(s.db.query('SELECT count(*) n FROM orders').get()).toEqual({n:0});
  expect(s.get<any>('current').error).toBe(scenario==='timeout'?'timeout':scenario==='truncated'?'invalid_json':'invalid_schema');
  if(scenario==='timeout'){expect(Date.now()-start).toBeGreaterThanOrEqual(LIMITS.timeoutMs);const pid=Number(readFileSync(join(dir,'brain-pid'),'utf8'));expect(()=>process.kill(pid,0)).toThrow();}
 }finally{s.close();}
},135000);
