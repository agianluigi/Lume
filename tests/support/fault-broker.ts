import { Database } from 'bun:sqlite';
import {renameSync} from 'node:fs';
const root=process.argv[2];
const db=new Database(root+'/broker.sqlite',{create:true});
db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS accepted (n INTEGER PRIMARY KEY, payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS stops (id INTEGER PRIMARY KEY, payload TEXT NOT NULL);');
let delayMs=0;
let stopDelayMs=0,skewMs=0,raceCancel=false;
const stops=()=> (db.query('SELECT id,payload FROM stops ORDER BY id').all() as any[]).map(r=>({algoId:String(r.id),...JSON.parse(r.payload)}));
const rows=()=> (db.query('SELECT n,payload FROM accepted ORDER BY n').all() as any[]).map(r=>({n:r.n,...JSON.parse(r.payload)}));
const server=Bun.serve({hostname:'127.0.0.1',port:0,idleTimeout:60,async fetch(request){
  const url=new URL(request.url),path=url.pathname;
  const ok=(data:unknown)=>Response.json({code:'0',data});
  if(path==='/control'){const x=await request.json() as any;delayMs=x.delayMs??delayMs;stopDelayMs=x.stopDelayMs??stopDelayMs;skewMs=x.skewMs??skewMs;raceCancel=x.raceCancel??raceCancel;return Response.json({ok:true});}
  if(path==='/stats')return Response.json({count:rows().length,orders:rows(),stops:stops()});
  if(path==='/gap'){
    for(const stop of stops().filter(s=>s.state==='live')){
      const row=db.query('INSERT INTO accepted(payload) VALUES (?)').run(JSON.stringify({instId:stop.instId,side:'sell',sz:stop.sz,px:'85',clOrdId:'exchange-'+stop.algoId}));
      db.query('UPDATE stops SET payload=? WHERE id=?').run(JSON.stringify({...stop,state:'effective',ordId:String(row.lastInsertRowid)}),stop.algoId);
    }return Response.json({ok:true});
  }
  if(path.startsWith('/api/')&&Math.abs(Date.now()+skewMs-Date.parse(request.headers.get('OK-ACCESS-TIMESTAMP')??new Date().toISOString()))>30000)return Response.json({code:'50102',data:[]});
  if(path==='/api/v5/trade/order-algo'&&request.method==='POST'){
    const body=await request.json() as any;
    const row=db.query('INSERT INTO stops(payload) VALUES (?)').run(JSON.stringify({...body,state:'live'}));
    if(stopDelayMs)await Bun.sleep(stopDelayMs);
    return ok([{sCode:'0',algoId:String(row.lastInsertRowid),algoClOrdId:body.algoClOrdId}]);
  }
  if(path==='/api/v5/trade/order-algo'){
    const stop=stops().find(s=>s.algoClOrdId===url.searchParams.get('algoClOrdId'));
    return stop?ok([stop]):Response.json({code:'51603',data:[]});
  }
  if(path==='/api/v5/trade/cancel-algos'){
    const requests=await request.json() as any[];
    if(raceCancel){for(const x of requests){const stop=stops().find(s=>s.algoId===x.algoId);if(stop?.state==='live'){const row=db.query('INSERT INTO accepted(payload) VALUES (?)').run(JSON.stringify({instId:stop.instId,side:'sell',sz:stop.sz,px:'85',clOrdId:'exchange-'+stop.algoId}));db.query('UPDATE stops SET payload=? WHERE id=?').run(JSON.stringify({...stop,state:'effective',ordId:String(row.lastInsertRowid)}),stop.algoId);}}}
    return ok(requests.map(x=>{const stop=stops().find(s=>s.algoId===x.algoId);if(!stop||stop.state!=='live')return {sCode:'51400'};db.query('UPDATE stops SET payload=? WHERE id=?').run(JSON.stringify({...stop,state:'canceled'}),stop.algoId);return {sCode:'0',algoId:stop.algoId};}));
  }
  if(path==='/api/v5/account/config')return ok([{uid:'fake-account',acctLv:'1'}]);
  if(path==='/api/v5/account/balance'){
    const orders=rows(),qty=orders.reduce((s,r)=>s+(r.side==='buy'?1:-1)*Number(r.sz),0);
    const cash=100-orders.reduce((s,r)=>s+(r.side==='buy'?1:-1)*Number(r.sz)*Number(r.px),0);
    return ok([{details:[{ccy:'EUR',cashBal:cash.toFixed(8),availBal:cash.toFixed(8)},{ccy:'BTC',cashBal:qty.toFixed(8),availBal:qty.toFixed(8)}]}]);
  }
  if(path==='/api/v5/trade/orders-pending')return ok([]);
  if(path==='/api/v5/trade/order'&&request.method==='POST'){
    const body=await request.json();
    // Deliberately accepts repeated clOrdId, so broker dedup cannot conceal client bugs.
    const row=db.query('INSERT INTO accepted(payload) VALUES (?)').run(JSON.stringify(body));
    const wait=delayMs;if(wait)await Bun.sleep(wait);
    return ok([{sCode:'0',ordId:String(row.lastInsertRowid)}]);
  }
  if(path==='/api/v5/trade/order'){
    const r=rows().find(x=>url.searchParams.has('ordId')?String(x.n)===url.searchParams.get('ordId'):x.clOrdId===url.searchParams.get('clOrdId'));
    if(!r)return Response.json({code:'51603',data:[]});
    return ok([{instId:r.instId,side:r.side,ordId:String(r.n),state:'filled',accFillSz:r.sz,avgPx:r.px,fee:'0',feeCcy:'EUR'}]);
  }
  return new Response('Unexpected fake endpoint',{status:500});
}});
// Publish readiness only once the entire payload is on disk. Existence is the
// parent process' barrier, so creating the destination before writing races it.
await Bun.write(root+'/broker-ready.json.tmp',JSON.stringify({pid:process.pid,url:server.url.origin}));
renameSync(root+'/broker-ready.json.tmp',root+'/broker-ready.json');
