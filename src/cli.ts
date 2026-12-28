import { readConfig,validate } from './config';
import { markets } from './market';
import { Store } from './store';
import { simulate } from './engine';
import { external } from './external';
import { report } from './report';
import { due,rome,slotId,slotAgeMinutes } from './calendar';
import type { Result } from './types';
import { analyses } from './analysis';
import { backtest } from './backtest';
import { notify } from './notify';
import { mkdir } from 'node:fs/promises';
import { acquire } from './lease';
import {entryConfirmation} from './multi-timeframe';
import {DEFAULT_PROFILE,evaluate,validateProfile} from './decision-model';
const args=process.argv.slice(2), command=args[0]??'status';
const option=(name:string)=>{const i=args.indexOf(name);return i<0?undefined:args[i+1];};
async function main() {
  const c=await readConfig(args.includes('--fake'));
  const mode=option('--mode');if(mode) c.mode=mode as any;
  const style=option('--style');if(style)c.style=style as any;
  validate(c);
  if(args.includes('--fake')&&c.mode!=='fake') throw new Error('--fake non può usare una modalità con rete');
  if(command==='configure') {
    if(c.mode==='fake') throw new Error('Non salvare fixture come configurazione operativa');
    await Bun.write('config.local.json',JSON.stringify(c,null,2));console.log('Configurazione locale salvata. Nessun ordine inviato.');return;
  }
  const store=new Store(`state/${c.mode}/agent.sqlite`);
  if(c.executionPolicy==='assisted'&&!args.includes('--fake'))store.put('executionPolicy','assisted');
  try {
    if(['pause','resume','stop'].includes(command)) {
      store.put(command==='stop'?'schedulerStop':'paused',command!=='resume');
      console.log(command==='stop'?'Arresto richiesto: le posizioni non vengono liquidate.':command==='pause'?'Nuovi ingressi sospesi; uscite ancora attive.':'Nuovi ingressi riabilitati, salvo blocchi di rischio.');return;
    }
    if(command==='analyze'||command==='backtest') {
      const data=await markets(c);
      const output=command==='analyze'?{warnings:data.warnings,assets:analyses(data.items)}:{warnings:data.warnings,result:backtest(c,data.items)};
      await mkdir('outputs/research',{recursive:true});
      const file=`outputs/research/${command}-${c.mode}-${c.style}.json`;
      await Bun.write(file,JSON.stringify(output,null,2));console.log(file);console.log(JSON.stringify(command==='backtest'?output:{assets:data.items.length,warnings:data.warnings},null,2));return;
    }
    if(command==='status') {console.log(JSON.stringify({config:c,runtime:store.get('runtime'),paused:store.get('paused'),halted:store.get('halted'),verifiedFeeBps:store.get('verifiedFeeBps'),portfolio:store.get('portfolio'),lastRun:store.get('baton'),pending:store.db.query("SELECT id,status FROM orders WHERE status IN ('prepared','accepted','unknown')").all()},null,2));return;}
    if(command==='report') {const r=store.get<Result>('baton');if(!r)throw new Error('Nessun ciclo registrato');console.log(await report(r));return;}
    const run=async(id:string)=>{
      const requestedStyle=store.get<string>('requestedStyle');
      if(requestedStyle==='daily'||requestedStyle==='selective')c.style=requestedStyle;
      c.decisionProfile=validateProfile(store.get<any>('decisionProfile')??structuredClone(DEFAULT_PROFILE));
      const fetched=await markets(c);
      const positions=Object.values(store.get<any>('portfolio')?.positions??{}) as any[];
      if(positions.some(p=>p.decisionProfile&&p.style!==c.style)){
        const alternate=await markets({...c,style:c.style==='daily'?'selective':'daily'});
        fetched.warnings.push(...alternate.warnings);
        for(const m of fetched.items){const other=alternate.items.find(x=>x.instId===m.instId);if(other){m.exitCandles=other.candles;m.exitBarMs=other.barMs;}}
      }
      const marketSnapshot={receivedAt:new Date().toISOString(),...fetched};
      const decisionSnapshot={at:Date.now(),style:c.style,assets:fetched.items.map(m=>{
        const pos=positions.find(p=>p.instId===m.instId);
        const exitMarket=pos?.style===c.style?m:m.exitCandles?{...m,candles:m.exitCandles,barMs:m.exitBarMs!}:null;
        return {...evaluate(m,c.decisionProfile!,Date.now()),entryConfirmation:c.style==='daily'&&c.dailyMultiFrame?entryConfirmation(m,Date.now()):null,positionDecision:pos?.decisionProfile&&exitMarket?evaluate(exitMarket,pos.decisionProfile,Date.now()):null};
      })};
      store.atomic(()=>{
        store.put('marketSnapshot',marketSnapshot);store.put('analyses',analyses(fetched.items));
        store.put('decisionSnapshot',decisionSnapshot);store.event('decision_analysis',{runId:id,...decisionSnapshot});
      });
      const result=['fake','paper'].includes(c.mode)?simulate(store,c,fetched.items,id,Date.now(),fetched.warnings):await external(store,c,fetched.items,id,Date.now(),args.includes(c.mode==='live'?'--execute-live':'--execute-demo'));
      if(['demo','live'].includes(c.mode))result.messages.push(...fetched.warnings);
      store.put('cycleHealth',{status:result.status==='reconciliation_required'?'failed':'completed',at:Date.now()});
      console.log(JSON.stringify(result,null,2));console.log('Documento: '+await report(result));
      await notify(store,result);
    };
    if(command==='once') {
      const now=Date.now(),slot=option('--slot')??due(now,c.slots);
      if(slot&&!c.slots.includes(slot))throw new Error('Slot non configurato');
      if(slot&&slot>rome(now).time)throw new Error('Slot futuro');
      if(option('--slot')&&slot&&slotAgeMinutes(now,slot)>2){
        store.event('missed_slot',{slot:slotId(now,slot),message:'Slot scaduto, ordini non recuperati'});
        console.log('Slot scaduto: ciclo saltato, nessun ordine arretrato.');return;
      }
      // Explicit manual checks use current time; --slot is an idempotent scheduled slot.
      const id=option('--slot')?slotId(now,slot!):'manual-'+new Date(now).toISOString().slice(0,16);
      await run(id);return;
    }
    if(command!=='schedule') throw new Error('Comando: once | status | configure | schedule | report | analyze | backtest');
    console.log('Scheduler attivo; interrompere con Ctrl+C. Nessun avvio automatico dopo reboot.');
    const releaseScheduler=acquire(store,'schedulerLease');
    store.put('schedulerStop',false);
    let previous='';
    let lastMonitor=0;
    const interval=Number(option('--monitor-seconds')??60)*1000;
    if(!Number.isFinite(interval)||interval<60000)throw new Error('Intervallo minimo monitor: 60 secondi');
    try {for(;;) {
      if(store.get('schedulerStop'))break;
      store.put('runtime',{pid:process.pid,status:'running',heartbeat:new Date().toISOString(),mode:c.mode,executionEnabled:args.includes(c.mode==='live'?'--execute-live':'--execute-demo')});
      const now=Date.now(),d=rome(now),slot=due(now,c.slots);
      const current=slot?slotId(now,slot):'';
      if(current&&current!==previous) {
        if(slotAgeMinutes(now,slot!)<=2) {
          try {await run(current);}catch(e:any){store.put('cycleHealth',{status:'failed',at:Date.now()});store.event('error',{message:e.message});console.error(e.message);}
        } else store.event('missed_slot',{slot:current,message:'Slot scaduto, ordini non recuperati'});
        previous=current;
      }
      if(now-lastMonitor>=interval) {
        try {await run('monitor-'+new Date(now).toISOString().slice(0,16));}catch(e:any){store.put('cycleHealth',{status:'failed',at:Date.now()});store.event('error',{message:e.message});console.error(e.message);}
        lastMonitor=now;
      }
      await Bun.sleep(30000);
    }} finally {store.put('runtime',{pid:process.pid,status:'stopped',heartbeat:new Date().toISOString()});releaseScheduler();}
  } finally {store.close();}
}
main().catch((e:any)=>{console.error(e.message??'Errore');process.exitCode=1;});
