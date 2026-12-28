import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {validate} from '../src/config';
import {OKX} from '../src/okx';
import {Store} from '../src/store';
import {deskData} from './desk';
import {dashboardData} from './data';
import {prepare,confirm,reconcile,type Ticket,type Deps} from './manual-orders';
import {rome} from '../src/calendar';
export async function manualRequest(root:string,mode:string,action:string,payload:any){
 if(!['live','demo'].includes(mode))throw Error('Invio disponibile solo su conto reale o OKX Demo');
 const c=validate(JSON.parse(readFileSync(join(root,existsSync(join(root,'config.local.json'))?'config.local.json':'config.json'),'utf8')));c.mode=mode as any;
 const api=new OKX(c),s=new Store(join(root,'state',mode,'manual.sqlite'));
 const deps:Deps={identity:api.identity,place:b=>api.place(b),order:(i,id)=>api.order(i,id),stop:id=>api.stopDetails(id),context:async(t:Ticket)=>{
  if(!t||!['BTC','ETH','SOL','BNB','DOGE'].includes(t.asset)||!['EUR','USDC'].includes(t.quote)||t.product!=='spot'||!['daily','selective'].includes(t.style))throw Error('Selezione non supportata per invio diretto');
  const d=await deskData(root,mode,t.asset,t.quote,'spot',t.style);
  const [account,balance,ticks,openOrders,time,...algoLists]=await Promise.all([api.account(),api.balance(),api.request('GET','/api/v5/market/ticker?instId='+d.market.instId),api.openOrders(),api.request('GET','/api/v5/public/time'),...['conditional','oco','trigger','move_order_stop'].map(type=>api.request('GET','/api/v5/trade/orders-algo-pending?ordType='+type+'&instType=SPOT'))]);
  if(!time[0]?.ts||Math.abs(Number(time[0].ts)-Date.now())>5000)throw Error('Orologio non sincronizzato con OKX');
  if(!account[0]?.uid||!Array.isArray(balance[0]?.details)||!ticks[0])throw Error('Conto o saldo non verificabile');
  if(algoLists.some(rows=>rows.length>=100))throw Error('Elenco protezioni incompleto: verificare su OKX');
  const state:any=dashboardData(root,mode),positions=state.portfolio?.positions??[];
  const botExposure=positions.reduce((n:number,p:any)=>n+Number(p.cost),0),botAssetExposure=positions.filter((p:any)=>p.instId.startsWith(t.asset+'-')).reduce((n:number,p:any)=>n+Number(p.cost),0);
  const db=new Store(join(root,'state',mode,'agent.sqlite'));let botBuysToday=0;
  try{for(const row of db.db.query('SELECT payload,status FROM orders').all() as any[]){if(row.status==='rejected')continue;const p=JSON.parse(row.payload);const o=p.proposal??p;if(o.side==='buy'){if(!Number.isFinite(p.created))throw Error('Storico acquisti bot da riconciliare');if(rome(p.created).date===rome(Date.now()).date)botBuysToday++;}}}finally{db.close();}
  return {...d,at:Date.now(),market:{...d.market,bid:ticks[0].bidPx,ask:ticks[0].askPx,ts:Number(ticks[0].ts)},wallet:balance[0].details.map((w:any)=>({ccy:w.ccy,available:w.availBal})),health:state.health,executionEnabled:state.runtime?.executionEnabled,paused:state.paused||state.stopRequested,halted:state.halted||Number(state.portfolio?.initial)-Number(state.last?.equity)>=Number(c.risk.maxLossEUR),acctLv:account[0].acctLv,openOrders,algos:algoLists.flat(),botBuysToday,botExposure,botAssetExposure};
 }};
 try{if(action==='prepare')return await prepare(s,deps,payload);if(action==='confirm'){if(payload?.confirmed!==true||!/^om[a-f0-9]{28}$/.test(payload.id??''))throw Error('Conferma esplicita mancante');return await confirm(s,deps,payload.id);}if(action==='status')return await reconcile(s,deps);throw Error('Azione non supportata');}finally{s.close();}
}
