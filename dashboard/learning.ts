import {Database} from 'bun:sqlite';
import {mkdirSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {dashboardData} from './data';
import {OKX} from '../src/okx';
import {validate} from '../src/config';
import {purchaseHistory} from './purchases';
export function outcome(action:string,entryBid:number,entryAsk:number,endBid:number,endAsk:number,feeBps:number){
 const f=feeBps/10000;
 if(![entryBid,entryAsk,endBid,endAsk].every(v=>Number.isFinite(v)&&v>0)||!Number.isFinite(f)||f<0||f>=1||entryAsk<entryBid||endAsk<endBid)return null;
 const benchmark=(endBid/entryAsk*(1-f)/(1+f)-1)*100;
 return {pricePct:(endBid/entryBid-1)*100,buyNetPct:benchmark,sellAvoidedPct:(entryBid*(1-f)/(endAsk*(1+f))-1)*100,action};
}
export function observe(db:Database,s:any,now=Date.now()){
 db.exec('CREATE TABLE IF NOT EXISTS lessons(id TEXT PRIMARY KEY, at INTEGER, due INTEGER, body TEXT); CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY, at INTEGER, body TEXT); CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT);');
 const fresh=s.health?.ok===true&&now-Date.parse(s.snapshotAt)<120000&&now-Date.parse(s.snapshotAt)>=-5000;
 const pending=db.query('SELECT id,due,body FROM lessons WHERE due<=?').all(now) as any[];
 db.transaction(()=>{
 for(const row of pending){const rec=JSON.parse(row.body);if(rec.status!=='waiting')continue;const m=s.assets?.find((m:any)=>m.instId===rec.pair);
  if(now-row.due>120000){rec.status='missed';rec.note='Il sistema non ha osservato il prezzo entro due minuti dalla scadenza. Nessun risultato inventato.';}
  else if(fresh&&m&&m.ts>=row.due&&now-m.ts<60000&&m.ts<=now+5000){const result=outcome(rec.action,rec.bid,rec.ask,m.bid,m.ask,rec.feeBps);if(!result)continue;Object.assign(rec,{status:'measured',measuredAt:now,quoteAt:m.ts,result});}else continue;
  db.query('UPDATE lessons SET body=? WHERE id=?').run(JSON.stringify(rec),row.id);
 }
 const lastRaw=(db.query("SELECT value FROM meta WHERE key='signals'").get() as any)?.value;const previous=lastRaw?JSON.parse(lastRaw):{};const current:any={};
 for(const d of s.decisionSnapshot?.assets??[]){const m=s.assets?.find((m:any)=>m.instId===d.instId);if(!fresh||!d.ready||!Number.isFinite(d.at)||now-d.at>120000||d.at>now+5000||!m||now-m.ts>60000||m.ts>now+5000||!Number.isFinite(m.bid)||!Number.isFinite(m.ask)||m.bid<=0||m.ask<m.bid)continue;
  const style=s.effectiveStyle,bar=m.candles?.at(-1)?.ts;if(!Number.isFinite(bar))continue;
  const action=d.decision==='BUY'&&style==='daily'&&!d.entryConfirmation?.allowed?'HOLD':d.decision;
  const profile=createHash('sha256').update(JSON.stringify(d.profile)).digest('hex').slice(0,12),id=[d.instId,style,bar,profile].join(':');
  const fee=Number(s.settings?.feeBps);if(!Number.isFinite(fee)||fee<0)continue;
  const rec={pair:d.instId,style,action,at:now,due:now+(style==='daily'?3600000:72*3600000),bid:m.bid,ask:m.ask,feeBps:fee,profile:d.profile,buy:d.buy,sell:d.sell,status:'waiting',basis:'Regole tecniche e conferma Daily; non è il consiglio IA né un ordine.'};
  db.query('INSERT OR IGNORE INTO lessons VALUES(?,?,?,?)').run(id,now,rec.due,JSON.stringify(rec));
  current[d.instId]=action;
  if(previous[d.instId]&&previous[d.instId]!==action)db.query('INSERT INTO alerts(at,body) VALUES(?,?)').run(now,JSON.stringify({pair:d.instId,text:'Il segnale tecnico è passato da '+previous[d.instId]+' a '+action+'. Controlla i motivi prima di decidere.'}));
 }
 if(fresh)db.query("INSERT INTO meta VALUES('signals',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(current));
 const health=JSON.stringify(s.health?.issues??['unavailable']),prior=(db.query("SELECT value FROM meta WHERE key='health'").get() as any)?.value;
 if(health!==prior){db.query('INSERT INTO alerts(at,body) VALUES(?,?)').run(now,JSON.stringify({text:fresh?'Il monitor torna a fornire dati aggiornati.':'Dati o protezioni da verificare: '+(s.health?.issues??['unavailable']).join(', ')}));db.query("INSERT INTO meta VALUES('health',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(health);}
 }).immediate();
}
function journal(root:string,mode:string){if(!['live','demo'].includes(mode))throw Error('Disponibile per Conto reale e Demo');const dir=join(root,'state',mode);mkdirSync(dir,{recursive:true});const db=new Database(join(dir,'learning.sqlite'));db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=1500;');return db;}
export function recordLearning(root:string,mode='live'){const s=dashboardData(root,mode),db=journal(root,mode);try{observe(db,s);}finally{db.close();}}
export function learningReport(root:string,mode:string){const file=join(root,'state',mode,'learning.sqlite');if(!['live','demo'].includes(mode))throw Error('Disponibile in Conto reale e Demo');if(!existsSync(file))return {rows:[],alerts:[]};const db=new Database(file,{readonly:true});try{return {rows:(db.query('SELECT body FROM lessons ORDER BY at DESC LIMIT 300').all() as any[]).map(r=>JSON.parse(r.body)),alerts:(db.query('SELECT at,body FROM alerts ORDER BY id DESC LIMIT 30').all() as any[]).map(r=>({at:r.at,...JSON.parse(r.body)}))};}finally{db.close();}}
export function reconcileAmounts(groups:any[],trading:any[],funding:any[]){
 const assets=[...new Set([...groups.map(g=>g.asset),...trading.map(r=>r.ccy),...funding.map(r=>r.ccy)])].filter(x=>['BTC','ETH','SOL','BNB','DOGE'].includes(x));
 return assets.map(asset=>{const history=groups.filter(g=>g.asset===asset),t=trading.filter(r=>r.ccy===asset).reduce((a,r)=>a+Number(r.cashBal),0),f=funding.filter(r=>r.ccy===asset).reduce((a,r)=>a+Number(r.bal),0),expected=history.length&&history.every(g=>!g.incompleteInventory)?history.reduce((a,g)=>a+g.remaining,0):null;return {asset,trading:t,funding:f,total:t+f,expected,difference:expected===null?null:t+f-expected};});
}
const cache=new Map<string,{at:number,promise:Promise<any>}>();
export function reconciliation(root:string,mode:string){if(!['live','demo'].includes(mode))throw Error('Disponibile in Conto reale e Demo');const key=root+mode,old=cache.get(key);if(old&&Date.now()-old.at<30000)return old.promise;
 const promise=(async()=>{const file=existsSync(join(root,'config.local.json'))?'config.local.json':'config.json',c=validate(JSON.parse(readFileSync(join(root,file),'utf8')));c.mode=mode as any;const api=new OKX(c);const [balance,funding,orders,algos,history]=await Promise.all([api.balance(),api.request('GET','/api/v5/asset/balances'),api.openOrders(),api.request('GET','/api/v5/trade/orders-algo-pending?ordType=conditional'),purchaseHistory(root,mode)]);
 if(!Array.isArray(balance[0]?.details)||!Array.isArray(funding)||!Array.isArray(orders)||!Array.isArray(algos))throw Error('Risposta conto incompleta');
 const rows=reconcileAmounts(history.groups,balance[0].details,funding);if(rows.some(r=>![r.trading,r.funding,r.total].every(Number.isFinite)))throw Error('Saldo non valido');
 return {at:Date.now(),rows,historyError:history.error,historyAt:history.syncedAt,truncated:history.truncated,orders:orders.map((o:any)=>({pair:o.instId,side:o.side,size:o.sz,filled:o.accFillSz})),protections:algos.map((o:any)=>({pair:o.instId,side:o.side,size:o.sz,stop:o.slTriggerPx||null,target:o.tpTriggerPx||null,state:o.state})),scope:'Conti Trading e Funding, ordini spot aperti e ordini conditional restituiti da OKX. Earn, derivati, OCO e altri tipi di ordini non inclusi. Presenza di uno stop non prova copertura completa.'};})();cache.set(key,{at:Date.now(),promise});promise.catch(()=>cache.delete(key));return promise;
}
