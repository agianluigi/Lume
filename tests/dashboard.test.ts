import { test,expect } from 'bun:test';
import { mkdtempSync,writeFileSync,mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
import { Store } from '../src/store';
import { dashboardData } from '../dashboard/data';
import { handler } from '../dashboard/server';
import {DEFAULT_PROFILE} from '../src/decision-model';
test('corrupt AI archive does not disable trading dashboard data',()=>{const h=setup();mkdirSync(join(h.root,'state','ai-fake'),{recursive:true});writeFileSync(join(h.root,'state','ai-fake','agent.sqlite'),'not a database');const d=dashboardData(h.root,'fake');expect(d.available).toBe(true);expect((d.ai as any).current.error).toBe('ai_archive_unavailable');});
function setup(){
  const root=mkdtempSync(join(tmpdir(),'crypto-dashboard-'));
  writeFileSync(join(root,'config.json'),JSON.stringify({mode:'fake',style:'daily',quote:'EUR',host:'https://eea.okx.com',initialCash:'100',risk:null,feeBps:20,slippageBps:10,slots:['08:00','14:00','20:00','23:00']}));
  const s=new Store(join(root,'state','fake','agent.sqlite'));
  s.put('runtime',{status:'running',heartbeat:new Date().toISOString()});
  s.put('accountIdentity','PRIVATE-IDENTITY');s.put('secret','SECRET-SENTINEL');
  s.put('portfolio',{cash:'100',initial:'100',realized:'0',fees:'0',positions:{},private:'PRIVATE-FIELD'});
  s.close();return {root,app:handler(root,'test-token'),store:()=>new Store(join(root,'state','fake','agent.sqlite'))};
}
const request=(body:any,headers:any={})=>new Request('http://127.0.0.1:8787/api/control?mode=fake',{method:'POST',headers:{Origin:'http://127.0.0.1:8787','Content-Type':'application/json','X-Control-Token':'test-token',...headers},body:JSON.stringify(body)});
test('weight API validates, persists and versions profile without unpausing or changing risk',async()=>{
 const h=setup(),s=h.store();s.put('paused',true);s.put('halted',true);
 const invalid={...DEFAULT_PROFILE,weights:{...DEFAULT_PROFILE.weights,chart:-1}};
 expect((await h.app(request({action:'weights',profile:invalid}))).status).toBe(409);expect(s.get('decisionProfile')).toBeNull();
 expect((await h.app(request({action:'weights',profile:DEFAULT_PROFILE}))).status).toBe(200);
 expect(s.get<any>('decisionProfile').weights).toEqual(DEFAULT_PROFILE.weights);expect(s.get<any>('decisionProfile').version).toStartWith('human-');
 expect(s.get('paused')).toBe(true);expect(s.get('halted')).toBe(true);s.close();
});
test('dashboard exposes only whitelisted data and never secret files',async()=>{
  const h=setup();const result=JSON.stringify(dashboardData(h.root,'fake'));expect(result).not.toContain('PRIVATE');expect(result).not.toContain('SECRET');
  const before=h.store();const rows=before.db.query('SELECT count(*) n FROM events').get();before.close();
  expect((await h.app(new Request('http://127.0.0.1:8787/.env'))).status).toBe(404);
  const after=h.store();expect(after.db.query('SELECT count(*) n FROM events').get()).toEqual(rows);after.close();
});
test('dashboard rejects cross-origin, missing token and DNS-rebinding host',async()=>{
  const h=setup();expect((await h.app(request({action:'pause'},{Origin:'https://untrusted.example'}))).status).toBe(403);
  expect((await h.app(request({action:'pause'},{'X-Control-Token':''}))).status).toBe(403);
  expect((await h.app(new Request('http://untrusted.example/api/state'))).status).toBe(403);
  const s=h.store();expect(s.get('paused')).toBeNull();s.close();
});
test('human pause and resume are logged; hard risk block cannot be bypassed',async()=>{
  const h=setup();expect((await h.app(request({action:'pause'}))).status).toBe(200);
  const s=h.store();expect(s.get('paused')).toBe(true);expect((await h.app(request({action:'resume'}))).status).toBe(200);expect(s.get('paused')).toBe(false);
  s.put('halted',true);s.put('paused',true);expect((await h.app(request({action:'resume'}))).status).toBe(409);expect(s.get('paused')).toBe(true);
  expect(s.db.query("SELECT count(*) n FROM events WHERE kind='human_control'").get()).toEqual({n:2});s.close();
});
test('stop queues shutdown without selling; invalid commands do not mutate',async()=>{
  const h=setup();expect((await h.app(request({action:'sell-all'}))).status).toBe(409);
  expect((await h.app(request({action:'stop'}))).status).toBe(200);
  const s=h.store();expect(s.get('schedulerStop')).toBe(true);expect(s.get('paused')).toBe(true);expect(s.db.query('SELECT count(*) n FROM orders').get()).toEqual({n:0});s.close();
});
test('style control is picked up by the next real CLI cycle in isolated fake mode',async()=>{
  const h=setup();expect((await h.app(request({action:'style',style:'selective'}))).status).toBe(200);
  const cli=resolve('src/cli.ts');
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('OKX_')&&!k.startsWith('TELEGRAM_')));
  const child=Bun.spawnSync([process.execPath,cli,'once','--fake'],{cwd:h.root,env,stdout:'pipe',stderr:'pipe'});
  expect(child.exitCode).toBe(0);const s=h.store();expect(s.get<any>('baton').style).toBe('selective');s.close();
});
