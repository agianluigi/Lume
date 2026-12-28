/* Shared, deterministic chart calculations. No orders and no AI-generated prices. */
function lumeMap(d) {
  const price=Number(d.market.bid), rows=d.market.candles??[];
  if(!Number.isFinite(price)||price<=0||rows.length<5) return {levels:[],error:'Dati insufficienti'};
  if(rows.some(b=>!['open','high','low','close'].every(k=>Number.isFinite(Number(b[k]))&&Number(b[k])>0)||Number(b.high)<Math.max(+b.open,+b.close,+b.low)||Number(b.low)>Math.min(+b.open,+b.close)))return {levels:[],error:'Candele non valide'};
  const ranges=rows.slice(1).map((b,i)=>Math.max(+b.high- +b.low,Math.abs(+b.high- +rows[i].close),Math.abs(+b.low- +rows[i].close)));
  const atr=ranges.slice(-14).reduce((a,b)=>a+b,0)/Math.min(14,ranges.length);
  const tolerance=Math.max(atr*.15,price*.001),points=[];
  for(let i=2;i<rows.length-2;i++){
    const others=rows.slice(i-2,i+3).filter((_,j)=>j!==2);
    if(others.every(b=>+rows[i].high>+b.high))points.push({price:+rows[i].high,source:'massimo locale confermato'});
    if(others.every(b=>+rows[i].low<+b.low))points.push({price:+rows[i].low,source:'minimo locale confermato'});
  }
  points.push({price:Math.min(...rows.slice(-20).map(b=>+b.low)),source:'minimo delle ultime 20 candele'},{price:Math.max(...rows.slice(-20).map(b=>+b.high)),source:'massimo delle ultime 20 candele'});
  const groups=[];
  for(const p of points.sort((a,b)=>a.price-b.price)){
    const g=groups.at(-1);
    if(g&&p.price-g.low<=tolerance*2){g.points.push(p);g.high=p.price;}else groups.push({low:p.price,high:p.price,points:[p]});
  }
  const levels=groups.map(g=>{
    const center=g.points.reduce((s,p)=>s+p.price,0)/g.points.length,low=center-tolerance,high=center+tolerance;
    let touches=0,lastIndex=-10,lastAt=null;
    rows.forEach((b,i)=>{if(+b.high>=low&&+b.low<=high){if(i-lastIndex>=3)touches++;lastIndex=i;lastAt=b.ts;}});
    return {price:center,low,high,touches,lastAt,sources:[...new Set(g.points.map(p=>p.source))],distance:(center/price-1)*100,kind:low>price?'resistance':high<price?'support':'current'};
  });
  return {...lumeLadder(levels,price),zones:levels,atr,tolerance,error:null};
}
function lumeLadder(zones,price){
  const levels=zones.map(l=>({...l,distance:(l.price/price-1)*100,kind:l.low>price?'resistance':l.high<price?'support':'current'}));
  const support=levels.filter(l=>l.kind==='support').sort((a,b)=>b.price-a.price).slice(0,3).map((l,i)=>({...l,label:'S'+(i+1)}));
  const resistance=levels.filter(l=>l.kind==='resistance').sort((a,b)=>a.price-b.price).slice(0,3).map((l,i)=>({...l,label:'R'+(i+1)}));
  const current=levels.filter(l=>l.kind==='current').map(l=>({...l,label:'In zona'}));
  return {levels:[...resistance,...current,...support],support,resistance,current,price};
}
function lumeFrame(rows,barMs,now){
  if(!rows||rows.length<20)return 'Dati insufficienti';
  const last=rows.at(-1),age=now-(last.ts+barMs);
  if(age<0||age>barMs+120000)return 'Dati da aggiornare';
  const mean=rows.slice(-20).reduce((s,b)=>s+Number(b.close),0)/20;
  if(!Number.isFinite(mean)||mean<=0)return 'Dati non validi';
  const gap=(Number(last.close)/mean-1)*100;
  return Math.abs(gap)<.2?'Vicino alla media':gap>0?'Sopra la media':'Sotto la media';
}

function lumeTickPrice(zone,tick){
  const step=Number(tick);
  if(!Number.isFinite(step)||step<=0)return null;
  const units=Math.round(zone.price/step);
  if(!Number.isSafeInteger(units)||units<=0)return null;
  const [base,exp]=String(step).split('e');
  const digits=Math.max(0,(base.split('.')[1]||'').length-Number(exp||0));
  if(digits>16)return null;
  const value=(units*step).toFixed(digits);
  return +value>=zone.low&&+value<=zone.high?value:null;
}
