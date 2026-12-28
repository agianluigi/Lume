import {test,expect} from 'bun:test';
import {mkdtempSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../src/store';
import {handler} from '../dashboard/server';
function setup(){const root=mkdtempSync(join(tmpdir(),'orbit-dashboard-fault-'));mkdirSync(root+'/state/fake',{recursive:true});writeFileSync(root+'/config.json',JSON.stringify({risk:null}));const s=new Store(root+'/state/fake/agent.sqlite');const portfolio={cash:'100',initial:'100',fees:'0',realized:'0',positions:{}};s.put('portfolio',portfolio);s.put('runtime',{status:'running',heartbeat:new Date().toISOString()});s.put('baton',{runId:'old',at:new Date().toISOString(),status:'completed',portfolio,equity:'100'});s.event('audit',{message:'old'});return {root,s,app:handler(root,'test')};}
const request=()=>new Request('http://127.0.0.1:8787/api/state?mode=fake');
test('F8 HTTP snapshot remains complete while writer is killed inside transaction',async()=>{const h=setup(),child=Bun.spawn([process.execPath,resolve('tests/support/dashboard-writer.ts'),h.root],{env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot},stdout:'ignore',stderr:'pipe'});try{
 const deadline=Date.now()+5000;while(!existsSync(h.root+'/writing')){if(Date.now()>deadline)throw new Error('writer barrier timeout');await Bun.sleep(20);}
 for(let i=0;i<10;i++){const r=await h.app(request());expect(r.status).toBe(200);const d=await r.json();expect(d.portfolio.cash).toBe(100);expect(d.last.id).toBe('old');expect(d.events).toHaveLength(1);}
 const killed=Bun.spawnSync(['taskkill.exe','/PID',String(child.pid),'/F'],{stdout:'ignore',stderr:'ignore'});expect(killed.exitCode).toBe(0);await child.exited;
 const d=await(await h.app(request())).json();expect(d.portfolio.cash).toBe(100);expect(d.last.id).toBe('old');expect(h.s.db.query('PRAGMA integrity_check').get()).toEqual({integrity_check:'ok'});
}finally{if(child.exitCode===null)child.kill();h.s.close();}});
test('F8 corrupt journal row is reported, not silently presented as healthy',async()=>{const h=setup();try{h.s.db.query('INSERT INTO events(at,kind,body) VALUES (?,?,?)').run(new Date().toISOString(),'audit','{"message":');const r=await h.app(request());expect(r.status).toBe(200);const d=await r.json();expect(d.health.ok).toBe(false);expect(d.health.issues).toContain('archive_corrupt');}finally{h.s.close();}});
test('F8 heartbeat three hours old cannot say running or healthy',async()=>{const h=setup();try{h.s.put('runtime',{status:'running',heartbeat:new Date(Date.now()-10800000).toISOString()});const d=await(await h.app(request())).json();expect(d.runtime.status).toBe('stale');expect(d.health.ok).toBe(false);expect(d.health.issues).toContain('worker_stale');}finally{h.s.close();}});

test('F8 durable reconciliation ahead of baton is marked pending and displays last complete portfolio',async()=>{const h=setup();try{h.s.put('portfolio',{cash:'80',initial:'100',fees:'0',realized:'0',positions:{}});const d=await(await h.app(request())).json();expect(d.portfolio.cash).toBe(100);expect(d.last.equity).toBe(100);expect(d.health.ok).toBe(false);expect(d.health.issues).toContain('checkpoint_pending');}finally{h.s.close();}});
