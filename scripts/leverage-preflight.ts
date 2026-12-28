// Read-only capability inventory. Never changes account mode, borrows or submits orders.
import {readConfig} from '../src/config';
import {OKX} from '../src/okx';
const config=await readConfig();config.mode='live';
const api=new OKX(config);
const fields=(row:any,names:string[])=>Object.fromEntries(names.filter(k=>row[k]!==undefined).map(k=>[k,row[k]]));
const report:any={at:new Date().toISOString(),readOnly:true,enabled:false,limits:{marginEUR:'25',maxLeverage:4,personalBTCExcluded:true},checks:{}};
const jobs=[
 ['account','/api/v5/account/config',['acctLv','posMode','autoLoan','mgnIsoMode','ctIsoMode','spotBorrowAutoRepay']],
 ['balances','/api/v5/account/balance',['ccy','cashBal','availBal','liab','eq','collateralEnabled']],
 ...['MARGIN','SWAP','FUTURES'].map(t=>[t,'/api/v5/account/instruments?instType='+t,['instId','instType','state','baseCcy','quoteCcy','settleCcy','lever','minSz','lotSz','ctVal','ctValCcy','ctType','ruleType']]),
 ['positions','/api/v5/account/positions',['instId','instType','mgnMode','pos','ccy','lever','margin','liab']],
 ['fundingBTC','/api/v5/asset/balances?ccy=BTC',['ccy','bal','availBal','frozenBal']],
 ['isolated4x','/api/v5/account/adjust-leverage-info?instType=FUTURES&mgnMode=isolated&lever=4&instId=BTC-USD_UM_XPERP-310404',['maxLever','minLever','existOrd','estMgn','estMaxAmt']],
 ['isolatedCapacity','/api/v5/account/max-avail-size?instId=BTC-USD_UM_XPERP-310404&tdMode=isolated',['instId','availBuy','availSell']]
] as [string,string,string[]][];
await Promise.all(jobs.map(async([name,path,keys])=>{
 try{const data=await api.request('GET',path);if(!Array.isArray(data))throw new Error('Invalid response');
 const rows=name==='balances'?data.flatMap((r:any)=>r.details??[]):data;
 report.checks[name]={ok:true,count:rows.length,rows:rows.filter((r:any)=>!['MARGIN','SWAP','FUTURES'].includes(name)||/^(BTC|ETH|SOL|BNB|DOGE)-/.test(r.instId)).map((r:any)=>fields(r,keys))};
 }catch(e){report.checks[name]={ok:false,error:e instanceof Error?e.message:'Unknown error'};}
}));
await Bun.write('outputs/Leva-verifica-conto.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
