import {Database} from 'bun:sqlite';
import {mkdirSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {OKX} from '../src/okx';
import {validate} from '../src/config';
export interface PurchaseFill {id:string;orderId:string;instId:string;side:string;qty:string;price:string;fee:string;feeCcy:string;at:number}
export function normalizeFill(r:any):PurchaseFill|null {
 if(!/^(BTC|ETH|SOL|BNB|DOGE)-(EUR|USDC|USDT|USD)$/.test(r.instId)||!['buy','sell'].includes(r.side))return null;
 if(!r.billId||![r.fillSz,r.fillPx,r.fee??'0'].every(x=>/^-?\d+(\.\d+)?$/.test(String(x)))||Number(r.fillSz)<=0||Number(r.fillPx)<=0||!Number.isFinite(Number(r.ts)))throw new Error('Eseguito storico non valido');
 return {id:String(r.billId),orderId:String(r.ordId??''),instId:r.instId,side:r.side,qty:r.fillSz,price:r.fillPx,fee:r.fee??'0',feeCcy:r.feeCcy??'',at:Number(r.fillTime||r.ts)};
}
export function summarizePurchases(rows:PurchaseFill[]){
 const groups=new Map<string,any>();
 for(const r of [...rows].sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))){
  const [asset,quote]=r.instId.split('-'),q=Number(r.qty),price=Number(r.price),fee=Number(r.fee);
  const g=groups.get(r.instId)??{instId:r.instId,asset,quote,bought:0,netBought:0,spent:0,costWithFees:0,buyCount:0,remaining:0,remainingCost:0,realized:0,incompleteInventory:false,unconvertedFee:false};
  if(r.side==='buy'){
   const net=q+(r.feeCcy===asset?fee:0),cost=q*price-(r.feeCcy===quote?fee:0);
   if(net<=0)throw new Error('Commissione superiore alla quantità acquistata');
   g.bought+=q;g.netBought+=net;g.spent+=q*price;g.costWithFees+=cost;g.buyCount++;g.remaining+=net;g.remainingCost+=cost;
  }else{
   const removed=q-(r.feeCcy===asset?fee:0),proceeds=q*price+(r.feeCcy===quote?fee:0);
   if(removed>g.remaining+1e-12){g.incompleteInventory=true;g.remaining=0;g.remainingCost=0;}
   else{const allocated=g.remaining>0?g.remainingCost*removed/g.remaining:0;g.remaining-=removed;g.remainingCost-=allocated;g.realized+=proceeds-allocated;}
  }
  if(fee!==0&&![asset,quote].includes(r.feeCcy))g.unconvertedFee=true;
  groups.set(r.instId,g);
 }
 return [...groups.values()].map(g=>({...g,averageBuy:g.bought?g.spent/g.bought:null,averageBuyWithFees:g.netBought&&!g.unconvertedFee?g.costWithFees/g.netBought:null,remainingAverage:g.remaining>1e-12&&!g.incompleteInventory&&!g.unconvertedFee?g.remainingCost/g.remaining:null,realized:g.incompleteInventory||g.unconvertedFee?null:g.realized}));
}
export function purchasePerformance(rows:PurchaseFill[],bid:number|null,quoteAt:number|null,now=Date.now(),groupBy='fill'){
 const fresh=bid!==null&&Number.isFinite(bid)&&bid>0&&quoteAt!==null&&Number.isFinite(quoteAt)&&now-quoteAt>=-5000&&now-quoteAt<60000;
 const groups=new Map<string,any>();
 for(const r of rows.filter(r=>r.side==='buy')){
  const [asset,quote]=r.instId.split('-'),day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(r.at);
  const key=r.instId+':'+(groupBy==='day'?day:groupBy==='order'?(r.orderId||r.id):groupBy==='asset'?'all':r.id);
  const g=groups.get(key)??{key,instId:r.instId,asset,quote,at:r.at,lastAt:r.at,count:0,qty:0,netQty:0,gross:0,cost:0,unknownFee:false};
  const qty=Number(r.qty),price=Number(r.price),fee=Number(r.fee);
  g.at=Math.min(g.at,r.at);g.lastAt=Math.max(g.lastAt,r.at);g.count++;g.qty+=qty;g.netQty+=qty+(r.feeCcy===asset?fee:0);g.gross+=qty*price;g.cost+=qty*price-(r.feeCcy===quote?fee:0);g.unknownFee ||=fee!==0&&![asset,quote].includes(r.feeCcy);groups.set(key,g);
 }
 return [...groups.values()].sort((a,b)=>b.at-a.at).map(g=>{const available=fresh&&!g.unknownFee&&g.netQty>0;const value=available?g.netQty*bid!:null,pnl=value===null?null:value-g.cost;return {...g,average:g.gross/g.qty,averageNet:g.unknownFee?null:g.cost/g.netQty,value,pnl,pct:pnl===null?null:pnl/g.cost*100,quoteAt:fresh?quoteAt:null};});
}
const running=new Map<string,Promise<any>>();
export function purchaseHistory(root:string,mode:string){
 if(!['live','demo'].includes(mode))throw new Error('Storico exchange disponibile in Conto reale o OKX Demo');
 const key=root+mode;if(running.has(key))return running.get(key)!;
 const p=sync(root,mode).finally(()=>running.delete(key));running.set(key,p);return p;
}
async function sync(root:string,mode:string){
 const c=validate(JSON.parse(readFileSync(join(root,existsSync(join(root,'config.local.json'))?'config.local.json':'config.json'),'utf8')));c.mode=mode as any;const api=new OKX(c);
 const dir=join(root,'state',mode);mkdirSync(dir,{recursive:true});const db=new Database(join(dir,'purchases.sqlite'));
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS fills(id TEXT PRIMARY KEY,at INTEGER NOT NULL,body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);');
 const get=(key:string)=>(db.query('SELECT value FROM meta WHERE key=?').get(key) as any)?.value;
 const put=(key:string,v:string)=>db.query('INSERT INTO meta VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,v);
 let error:string|null=null,truncated=get('truncated')==='true';
 try{
  const identity=get('identity');if(identity&&identity!==api.identity)throw new Error('Archivio acquisti associato a una chiave diversa: riconciliare prima di unire i dati');
  put('identity',api.identity);
  if(Date.now()-Number(get('syncedAt')??0)>60000){
   try{
    let cursor='',exhausted=false;const batch:PurchaseFill[]=[];
    for(let page=0;page<10;page++){
     const rows=await api.request('GET','/api/v5/trade/fills-history?instType=SPOT&limit=100'+(cursor?'&after='+encodeURIComponent(cursor):''));
     if(!Array.isArray(rows))throw new Error('Storico OKX non valido');
     for(const r of rows){const fill=normalizeFill(r);if(fill)batch.push(fill);}
     if(rows.length<100){exhausted=true;break;}
     const next=String(rows.at(-1)?.billId??'');if(!next||next===cursor)throw new Error('Paginazione storico non valida');cursor=next;await Bun.sleep(250);
    }
    truncated=!exhausted;
    db.transaction(()=>{for(const r of batch)db.query('INSERT INTO fills VALUES(?,?,?) ON CONFLICT(id) DO NOTHING').run(r.id,r.at,JSON.stringify(r));put('syncedAt',String(Date.now()));put('truncated',String(truncated));}).immediate();
   }catch(e){error=e instanceof Error?e.message:'Sincronizzazione fallita';}
  }
  const rows=(db.query('SELECT body FROM fills ORDER BY at DESC,id DESC').all() as any[]).map(r=>JSON.parse(r.body) as PurchaseFill),groups=summarizePurchases(rows);
  await Promise.all(groups.map(async(g:any)=>{try{const response=await fetch(c.host+'/api/v5/market/ticker?instId='+encodeURIComponent(g.instId),{signal:AbortSignal.timeout(10000)});const payload:any=await response.json();const t=payload.code==='0'?payload.data?.[0]:null;if(response.ok&&Number.isFinite(Number(t?.ts))&&Date.now()-Number(t.ts)>=-5000&&Date.now()-Number(t.ts)<60000&&Number(t.bidPx)>0){g.bid=Number(t.bidPx);g.quoteAt=Number(t.ts);g.vsAveragePct=g.averageBuyWithFees?(g.bid/g.averageBuyWithFees-1)*100:null;}}catch{g.bid=null;}}));
  return {syncedAt:Number(get('syncedAt')??0),error,truncated,groups:groups.map(g=>({...g,performance:Object.fromEntries(['fill','order','day','asset'].map(kind=>[kind,purchasePerformance(rows.filter(r=>r.instId===g.instId),g.bid??null,g.quoteAt??null,Date.now(),kind)]))})),rows,
   scope:'Eseguiti spot disponibili via API OKX (finestra recente fino a 3 mesi) più quelli già archiviati localmente. Acquisti Convert, altri conti/exchange, trasferimenti e ordini non eseguiti possono non comparire. Non è uno storico fiscale completo.',
   methodology:'Media ponderata = somma prezzo × quantità / quantità acquistata. La media netta include le commissioni in crypto acquistata o valuta della coppia. EUR e USDC restano separati. Il costo residuo usa il costo medio mobile sulle vendite conosciute; non certifica il saldo attuale.'};
 }finally{db.close();}
}
