const DAY=86400000,H4=14400000;
function bars(raw:any[],period:number,minimum:number,now:number) {
 const rows=raw.filter(x=>x[8]==='1').map(x=>({ts:+x[0],open:+x[1],high:+x[2],low:+x[3],close:+x[4]})).sort((a,b)=>a.ts-b.ts);
 if(rows.length<minimum||rows.some((r,i)=>!Object.values(r).every(v=>Number.isFinite(v)&&v>0)||r.ts%period!==0||r.low>Math.min(r.open,r.close)||r.high<Math.max(r.open,r.close)||(i>0&&r.ts-rows[i-1].ts!==period))||rows.at(-1)!.ts!==Math.floor(now/period)*period-period)throw Error('Serie incompleta');
 return rows;
}
const rank=(p:number,prices:number[])=>100*prices.reduce((s,x)=>s+(x<p?1:x===p ? 0.5 : 0),0)/prices.length;
const pct=(p:number,base:number)=>(p/base-1)*100;
function bucket(r:number){return r<=20?0:r<=40?1:r<80?2:3;}
export function pacAnalysis(t:any,days:any[],hours:any[],mood:any,now=Date.now()){
 const price=Number(t.askPx),ts=Number(t.ts);
 if(t.instId!=='BTC-EUR'||!Number.isFinite(price)||price<=0||!(+t.bidPx>0&&+t.bidPx<=price)||!Number.isFinite(ts)||now-ts>60000||ts>now+5000)throw Error('Prezzo non valido');
 const daily=bars(days,DAY,90,now),four=bars(hours,H4,8,now);
 const closes=daily.map(x=>x.close),last30=closes.slice(-30),r30=rank(price,last30),r90=rank(price,closes.slice(-90));
 const avg=last30.reduce((s,x)=>s+x,0)/30;
 const [a,b,c]=four.slice(-3),floor=Math.min(...four.slice(-6).map(x=>x.low)),prevLow=Math.min(...four.slice(-7,-1).map(x=>x.low));
 const falling=price<floor||price<prevLow||(a.close>b.close&&b.close>c.close&&price<=b.close);
 const rebound=!falling&&b.close>a.close&&c.close>b.close&&c.low>b.low&&price>=c.close&&pct(price,floor)>=1;
 const moodTime=Number(mood?.timestamp)*1000;
 const fear=mood?.value!=null&&String(mood.value).trim()!==''&&Number.isInteger(+mood.value)&&+mood.value>=0&&+mood.value<=100&&now-moodTime>=-5000&&now-moodTime<36*3600000?+mood.value:null;
 const matches:number[]=[];
 // Compare only earlier completed days, leaving three full days for each outcome.
 for(let i=30;i+3<closes.length;i++){
  if(bucket(rank(closes[i],closes.slice(i-30,i)))!==bucket(r30)||(closes[i]<closes[i-3])!==(price<closes.at(-3)!))continue;
  matches.push(pct(closes[i+3],closes[i]));i+=2;
 }
 const sorted=matches.slice().sort((a,b)=>a-b),n=sorted.length;
 const median=n?(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2:null;
 const weak=n>=10&&median!==null&&median<0&&matches.filter(x=>x<0).length/n>=.6;
 const cheap=r30<=40&&price<avg;
 let verdict='regular';
 if(falling)verdict='fall';
 else if(r30>=80&&price>avg)verdict='high';
 else if(cheap&&weak)verdict='wait';
 else if(cheap&&rebound&&r30<=20&&r90<=30&&!weak&&fear!==null&&fear<75&&n>=10)verdict='great';
 else if(cheap&&rebound&&!weak&&(fear===null||fear<75))verdict='good';
 else if(cheap)verdict='wait';
 else if(fear!==null&&fear>=75&&price>avg)verdict='high';
 return {ts,price,r30,r90,avg,gap:pct(price,avg),floor,falling,rebound,verdict,fear,moodTime:fear===null?null:moodTime,weak,
  stats:{n,down:matches.filter(x=>x<0).length,median,days:daily.length},
  history:daily.slice(-62).map(x=>[x.ts,x.close]),lastBar:c.ts+H4,nextBar:c.ts+2*H4};
}
async function load(url:string,timeout=8000){
 const r=await fetch(url,{signal:AbortSignal.timeout(timeout)});if(!r.ok)throw Error('Fonte non disponibile');
 const j=await r.json() as any;if(!Array.isArray(j.data)||!j.data.length)throw Error('Dati assenti');return j.data;
}
let pending:Promise<ReturnType<typeof pacAnalysis>>|undefined,expires=0;
export function pacData(){
 if(pending&&Date.now()<expires)return pending;
 const base='https://eea.okx.com/api/v5/market/';
 expires=Date.now()+20000;
 pending=Promise.all([load(base+'ticker?instId=BTC-EUR'),load(base+'candles?instId=BTC-EUR&bar=1Dutc&limit=300'),load(base+'candles?instId=BTC-EUR&bar=4H&limit=12'),load('https://api.alternative.me/fng/?limit=1',3500).catch(()=>[])])
 .then(([t,d,h,m])=>pacAnalysis(t[0],d,h,m[0])).catch(e=>{expires=0;throw e;});
 return pending;
}

