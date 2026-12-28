import { test,expect } from 'bun:test';
import { mkdirSync,mkdtempSync,existsSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Store } from '../src/store';
const support=resolve('tests/support'),base=resolve('work/faults');mkdirSync(base,{recursive:true});
const cleanEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('OKX_')&&!key.startsWith('TELEGRAM_')));
const evidence:any[]=[];
const config={mode:'demo',style:'daily',quote:'EUR',initialCash:'100',host:'https://eea.okx.com',risk:{budget:'100',orderEUR:'10',maxAssetBps:2000,maxTotalBps:5000,maxLossEUR:'5',stopBps:500,takeProfitBps:1000,maxHoldHours:24,maxBuysPerDay:2,maxSpreadBps:50},feeBps:20,slippageBps:10,slots:['21:40']};
async function waitFor(check:()=>boolean|Promise<boolean>,timeout=10000){const start=Date.now();while(!await check()){if(Date.now()-start>timeout)throw new Error('Timed out waiting for fault barrier');await Bun.sleep(25);}}
function kill(pid:number){const result=Bun.spawnSync(['taskkill.exe','/PID',String(pid),'/F'],{stdout:'pipe',stderr:'pipe'});if(result.exitCode!==0)throw new Error('Hard kill failed for test PID '+pid);}
async function setup(){
  const root=mkdtempSync(base+'/case-');writeFileSync(root+'/config.json',JSON.stringify(config));
  const broker=Bun.spawn([process.execPath,support+'/fault-broker.ts',root],{cwd:root,env:cleanEnv,stdout:'pipe',stderr:'pipe'});
  await waitFor(()=>existsSync(root+'/broker-ready.json'));
  const {url}=await Bun.file(root+'/broker-ready.json').json();
  const stats=async()=>await(await fetch(url+'/stats')).json() as any;
  const control=async(delayMs:number)=>{await fetch(url+'/control',{method:'POST',body:JSON.stringify({delayMs})});};
  const children:any[]=[];
  const worker=(scenario='normal',runId='same-slot')=>{const p=Bun.spawn([process.execPath,support+'/fault-worker.ts',root,url,scenario,runId],{cwd:root,env:cleanEnv,stdout:'pipe',stderr:'pipe'});children.push(p);return p;};
  const end=async(p:any)=>({exit:await p.exited,out:await new Response(p.stdout).text(),error:await new Response(p.stderr).text()});
  const finish=async()=>{for(const p of [...children,broker]){if(p.exitCode===null)try{kill(p.pid);}catch{}await p.exited;}};
  return {root,broker,url,stats,control,worker,end,finish};
}
function record(name:string,detail:unknown){evidence.push({name,...detail as any});writeFileSync(resolve('outputs/Prove-guasti.json'),JSON.stringify(evidence,null,2));}
test('F1 hard PID kill after broker accepts first order; restart has exactly one',async()=>{
  const h=await setup();try{
    await h.control(30000);const first=h.worker();await waitFor(async()=>(await h.stats()).count===1);
    kill(first.pid);await first.exited;await h.control(0);
    const retry=await h.end(h.worker());const stats=await h.stats();
    record('F1',{killedPid:first.pid,retry,brokerOrders:stats.count,root:h.root});
    expect(retry.exit).toBe(0);expect(stats.count).toBe(1);
    expect(stats.stops.filter((s:any)=>s.state==='live')).toHaveLength(1);
    expect(stats.stops[0].sz).toBe('0.09');
    // Trigger follows the actual IOC fill, including its price limit, not a nominal 100 EUR.
    expect(Number(stats.stops[0].slTriggerPx)).toBe(Math.floor(Number(stats.orders[0].px)*0.95*100)/100);
    const s=new Store(h.root+'/agent.sqlite');try{expect(s.get<any>('portfolio').positions['BTC-EUR'].qty).toBe('0.09');expect(s.db.query("SELECT count(*) n FROM orders WHERE status='filled'").get()).toEqual({n:1});}finally{s.close();}
  }finally{await h.finish();}
},20000);
test('F2 two processes same slot separated by 500ms',async()=>{
  const h=await setup();try{
    await h.control(1500);const a=h.worker();await Bun.sleep(500);const b=h.worker();
    const [ra,rb]=await Promise.all([h.end(a),h.end(b)]);const stats=await h.stats();
    record('F2',{a:ra,b:rb,brokerOrders:stats.count,root:h.root});
    expect(stats.count).toBe(1);expect([ra.exit,rb.exit].sort()).toEqual([0,1]);expect(ra.error+rb.error).toContain('già attivo');
  }finally{await h.finish();}
},20000);
test('F3 broker accepts then sends no response for real 30 seconds',async()=>{
  const h=await setup();try{
    await h.control(30000);const start=Date.now();const first=await h.end(h.worker());
    await Bun.sleep(Math.max(0,31000-(Date.now()-start)));await h.control(0);
    const retry=await h.end(h.worker());const stats=await h.stats();
    record('F3',{elapsedMs:Date.now()-start,first,retry,brokerOrders:stats.count,root:h.root});
    expect(first.exit).toBe(0);expect(first.out).toContain('incerto');expect(retry.exit).toBe(0);expect(stats.count).toBe(1);
    const s=new Store(h.root+'/agent.sqlite');try{expect(s.db.query("SELECT count(*) n FROM orders WHERE status IN ('prepared','unknown','accepted')").get()).toEqual({n:0});}finally{s.close();}
  }finally{await h.finish();}
},45000);
for(const scenario of ['truncated','missing','negative','lowercase'])test('F4 malformed decision '+scenario+' is reported without orders or crash',async()=>{
  const h=await setup();try{const result=await h.end(h.worker(scenario));const stats=await h.stats();record('F4-'+scenario,{result,brokerOrders:stats.count,root:h.root});expect(result.exit).toBe(0);expect(stats.count).toBe(0);expect(result.out).toMatch(/rifiutat|non valid|decisore/i);}finally{await h.finish();}
},20000);
test('F4 malformed decision does not suppress an already triggered protective exit',async()=>{
  const h=await setup();try{
    await fetch(h.url+'/api/v5/trade/order',{method:'POST',body:JSON.stringify({instId:'BTC-EUR',clOrdId:'seed-position',side:'buy',sz:'0.09',px:'100'})});
    const result=await h.end(h.worker('truncated-protection'));
    const stats=await h.stats();record('F4-protection',{result,brokerOrders:stats.count,root:h.root});
    expect(result.exit).toBe(0);expect(stats.orders.filter((o:any)=>o.side==='sell').length).toBe(1);
  }finally{await h.finish();}
},20000);
test('F5 hard kill during baton transaction keeps old complete baton and reconciles order',async()=>{
  const h=await setup();try{
    const s=new Store(h.root+'/agent.sqlite');s.put('baton',{runId:'previous-complete',planNext:'verificare ordine'});s.close();
    const first=h.worker('baton-kill');await waitFor(()=>existsSync(h.root+'/baton-writing'));kill(first.pid);await first.exited;
    const check=new Store(h.root+'/agent.sqlite');try{expect(check.get<any>('baton').runId).toBe('previous-complete');expect(check.db.query('PRAGMA integrity_check').get()).toEqual({integrity_check:'ok'});}finally{check.close();}
    const retry=await h.end(h.worker());const stats=await h.stats();record('F5',{killedPid:first.pid,retry,brokerOrders:stats.count,root:h.root});expect(retry.exit).toBe(0);expect(stats.count).toBe(1);
  }finally{await h.finish();}
},20000);
test('F6 explicit 21:40 slot invoked at 22:05 cannot execute stale orders',async()=>{
  const h=await setup();try{
    const result=await h.end(h.worker('late-slot'));const s=new Store(h.root+'/state/fake/agent.sqlite');
    try{const row=s.db.query('SELECT count(*) n FROM orders').get() as any;record('F6',{result,simulatedOrders:row.n,root:h.root});expect(result.exit).toBe(0);expect(row.n).toBe(0);expect(result.out).toMatch(/scadut|saltat/i);}finally{s.close();}
  }finally{await h.finish();}
},20000);

test('F2 orphan disk lease plus two launches 500ms apart',async()=>{
 const h=await setup();try{
  const abandoned=Bun.spawn([process.execPath,'-e','setInterval(()=>{},1000)'],{env:cleanEnv,stdout:'ignore',stderr:'ignore'});
  const s=new Store(h.root+'/agent.sqlite');s.put('lease',{pid:abandoned.pid,token:'abandoned'});s.close();kill(abandoned.pid);await abandoned.exited;
  await h.control(1500);const a=h.worker();await Bun.sleep(500);const b=h.worker();const outcomes=await Promise.all([h.end(a),h.end(b)]);
  const stats=await h.stats();expect(stats.count).toBe(1);expect(stats.stops.filter((x:any)=>x.state==='live')).toHaveLength(1);expect(outcomes.map(x=>x.exit).sort()).toEqual([0,1]);record('F2-orphan',{outcomes,stats});
 }finally{await h.finish();}
},20000);

test('F6 exchange stop executes during 15 percent gap; restart does not sell twice',async()=>{
 const h=await setup();try{
  expect((await h.end(h.worker())).exit).toBe(0);expect((await h.stats()).stops.filter((x:any)=>x.state==='live')).toHaveLength(1);
  await fetch(h.url+'/gap',{method:'POST'});
  expect((await h.end(h.worker('gap'))).exit).toBe(0);expect((await h.end(h.worker('gap'))).exit).toBe(0);
  const stats=await h.stats();expect(stats.count).toBe(2);expect(stats.orders.filter((x:any)=>x.side==='sell')).toHaveLength(1);expect(stats.stops.filter((x:any)=>x.state==='live')).toHaveLength(0);
  const s=new Store(h.root+'/agent.sqlite');expect(s.get<any>('portfolio').positions).toEqual({});s.close();record('F6-gap',{stats});
 }finally{await h.finish();}
},20000);

test('F7 three-minute ticker cannot generate an exchange order',async()=>{const h=await setup();try{const r=await h.end(h.worker('stale-ticker'));expect(r.exit).toBe(0);expect((await h.stats()).count).toBe(0);expect(r.out).toContain('vecchio');record('F7-stale',{r});}finally{await h.finish();}},20000);

test('F7 clock skew 40 seconds causes signed rejection and no order',async()=>{const h=await setup();try{
 await fetch(h.url+'/control',{method:'POST',body:JSON.stringify({skewMs:40000})});const r=await h.end(h.worker());expect(r.exit).toBe(1);expect(r.error).toContain('50102');expect((await h.stats()).count).toBe(0);record('F7-clock',{r});
}finally{await h.finish();}},20000);

test('F6 remote trigger wins cancellation race; no second local sale',async()=>{const h=await setup();try{
 expect((await h.end(h.worker())).exit).toBe(0);
 await fetch(h.url+'/control',{method:'POST',body:JSON.stringify({raceCancel:true})});
 expect((await h.end(h.worker('local-exit','exit-slot'))).exit).toBe(0);
 expect((await Bun.file(h.root+'/result-local-exit.json').json()).orders).toHaveLength(0);
 const stats=await h.stats();expect(stats.count).toBe(2);expect(stats.stops.filter((x:any)=>x.state==='live')).toHaveLength(0);
 const s=new Store(h.root+'/agent.sqlite');expect(s.get<any>('portfolio').positions).toEqual({});s.close();record('F6-race',{stats});
}finally{await h.finish();}},20000);

test('F1 stop accepted but acknowledgement lost; restart finds one remote stop',async()=>{const h=await setup();try{
 await fetch(h.url+'/control',{method:'POST',body:JSON.stringify({stopDelayMs:30000})});
 const first=h.worker();await waitFor(async()=>(await h.stats()).stops.length===1);kill(first.pid);await first.exited;
 await fetch(h.url+'/control',{method:'POST',body:JSON.stringify({stopDelayMs:0})});
 expect((await h.end(h.worker())).exit).toBe(0);const stats=await h.stats();expect(stats.count).toBe(1);expect(stats.stops).toHaveLength(1);expect(stats.stops[0].state).toBe('live');record('F1-stop-ack',{stats});
}finally{await h.finish();}},20000);

 test('F6 normal local exit cancels its remote stop without leaving an orphan',async()=>{const h=await setup();try{
 expect((await h.end(h.worker())).exit).toBe(0);expect((await h.end(h.worker('local-exit','exit-slot'))).exit).toBe(0);
 const stats=await h.stats();expect(stats.count).toBe(2);expect(stats.stops.filter((x:any)=>x.state==='live')).toHaveLength(0);const s=new Store(h.root+'/agent.sqlite');expect(s.get<any>('portfolio').positions).toEqual({});s.close();record('F6-local',{stats});
 }finally{await h.finish();}},20000);
