import type { Market } from './types';
export interface Pattern {id:string;name:string;family:'candles'|'chart';direction:'bullish'|'bearish'|'neutral';start:number;end:number;formedAt:number;knownAt:number;trigger:number|null;invalidation:number|null;status:'candidate'|'confirmed'|'invalidated'|'neutral';confirmedAt:number|null;invalidatedAt:number|null;rule:string;meaning:string;active:boolean}
export const PATTERN_RULE_VERSION='ohlc-patterns-v1';
export const patternCatalog=['Doji','Spinning top','Hammer','Hanging man','Inverted hammer','Shooting star','Engulfing rialzista','Engulfing ribassista','Morning star','Evening star','Marubozu rialzista','Marubozu ribassista','Doppio massimo','Doppio minimo','Breakout rialzista','Breakout ribassista'];
export function scanPatterns(m:Market,asOf=Date.now()){
  const c=m.candles.filter(x=>x.ts+m.barMs<=asOf);
  const bars=c.map(x=>({t:x.ts,o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close)}));
  const valid=bars.length>=25&&bars.every((x,i)=>[x.t,x.o,x.h,x.l,x.c].every(Number.isFinite)&&x.l>0&&x.h>=Math.max(x.o,x.c)&&x.l<=Math.min(x.o,x.c)&&x.h>=x.l&&(i===0||x.t-bars[i-1].t===m.barMs));
  const found:Pattern[]=[];
  if(!valid)return {version:PATTERN_RULE_VERSION,scannedAt:asOf,available:false,bars:c.length,rules:patternCatalog.length,reason:'Servono almeno 25 candele OHLC chiuse, valide e consecutive.',found};
  function add(name:string,family:Pattern['family'],direction:Pattern['direction'],start:number,end:number,trigger:number|null,invalidation:number|null,rule:string,confirmed=false,knownIndex=end){
    const p:Pattern={id:`${m.instId}:${name}:${bars[end].t}`,name,family,direction,start,end,formedAt:bars[end].t+m.barMs,knownAt:bars[knownIndex].t+m.barMs,trigger,invalidation,status:direction==='neutral'?'neutral':confirmed?'confirmed':'candidate',confirmedAt:confirmed?bars[knownIndex].t+m.barMs:null,invalidatedAt:null,rule,meaning:direction==='bullish'?'Ipotesi di pressione rialzista; da confrontare con trend, volume e costi.':direction==='bearish'?'Ipotesi di pressione ribassista; non implica vendita allo scoperto.':'Indecisione o equilibrio: nessun voto direzionale.',active:false};
    for(let k=knownIndex+1;k<bars.length&&direction!=='neutral';k++){
      const b=bars[k];
      if(invalidation!==null&&(direction==='bullish'?b.l<=invalidation:b.h>=invalidation)){p.status='invalidated';p.invalidatedAt=b.t+m.barMs;break;}
      if(p.status==='candidate'&&trigger!==null&&(direction==='bullish'?b.c>trigger:b.c<trigger)){p.status='confirmed';p.confirmedAt=b.t+m.barMs;}
    }
    p.active=p.status==='confirmed'&&p.confirmedAt!==null&&p.confirmedAt>=bars.at(-1)!.t+m.barMs*1-2*m.barMs;
    found.push(p);
  }
  for(let i=3;i<bars.length;i++){
    const b=bars[i],prev=bars[i-1],span=b.h-b.l;if(span<=0)continue;
    const body=Math.abs(b.c-b.o),upper=b.h-Math.max(b.o,b.c),lower=Math.min(b.o,b.c)-b.l;
    const down=prev.c<bars[i-3].c,up=prev.c>bars[i-3].c;
    const entry=(name:string,dir:Pattern['direction'],start=i,rule='')=>add(name,'candles',dir,start,i,dir==='bullish'?Math.max(...bars.slice(start,i+1).map(x=>x.h)):dir==='bearish'?Math.min(...bars.slice(start,i+1).map(x=>x.l)):null,dir==='bullish'?Math.min(...bars.slice(start,i+1).map(x=>x.l)):dir==='bearish'?Math.max(...bars.slice(start,i+1).map(x=>x.h)):null,rule);
    if(body/span<=.1)entry('Doji','neutral',i,'Corpo ≤ 10% del range. Neutrale, non equivale a inversione.');
    else if(body/span<=.3&&upper>=body&&lower>=body)entry('Spinning top','neutral',i,'Corpo ≤ 30% del range e due ombre almeno pari al corpo.');
    if(body/span>.1&&body/span<=.35&&lower>=2*body&&upper<=.15*span){if(down)entry('Hammer','bullish',i,'Discesa nelle tre barre precedenti; ombra inferiore ≥ 2 corpi, superiore ≤ 15% del range.');if(up)entry('Hanging man','bearish',i,'Stessa geometria del martello dopo salita; serve una chiusura sotto il minimo.');}
    if(body/span>.1&&body/span<=.35&&upper>=2*body&&lower<=.15*span){if(down)entry('Inverted hammer','bullish',i,'Discesa precedente; ombra superiore ≥ 2 corpi, inferiore ≤ 15% del range.');if(up)entry('Shooting star','bearish',i,'Salita precedente; ombra superiore ≥ 2 corpi, inferiore ≤ 15% del range.');}
    if(down&&prev.c<prev.o&&b.c>b.o&&b.o<=prev.c&&b.c>=prev.o&&body>Math.abs(prev.c-prev.o))entry('Engulfing rialzista','bullish',i-1,'Il corpo verde ingloba quello rosso dopo una discesa; poi serve una chiusura sopra il massimo del pattern.');
    if(up&&prev.c>prev.o&&b.c<b.o&&b.o>=prev.c&&b.c<=prev.o&&body>Math.abs(prev.c-prev.o))entry('Engulfing ribassista','bearish',i-1,'Il corpo rosso ingloba quello verde dopo una salita; poi serve una chiusura sotto il minimo.');
    if(body/span>=.9)entry(b.c>b.o?'Marubozu rialzista':'Marubozu ribassista',b.c>b.o?'bullish':'bearish',i,'Corpo ≥ 90% del range; nessuna previsione certa di continuazione.');
    const first=bars[i-2],fspan=first.h-first.l,mid=prev;
    if(fspan>0&&Math.abs(first.c-first.o)>=fspan*.5&&Math.abs(mid.c-mid.o)<=Math.abs(first.c-first.o)*.3){
      if(first.c<first.o&&b.c>b.o&&b.c>(first.o+first.c)/2&&first.c<bars[i-3].c)entry('Morning star','bullish',i-2,'Tre corpi: forte ribasso, corpo piccolo, recupero sopra metà del primo. Variante senza gap per mercato continuo.');
      if(first.c>first.o&&b.c<b.o&&b.c<(first.o+first.c)/2&&first.c>bars[i-3].c)entry('Evening star','bearish',i-2,'Tre corpi: forte rialzo, corpo piccolo, discesa sotto metà del primo. Variante senza gap per mercato continuo.');
    }
    if(i>=20){
      const previous=bars.slice(i-20,i),res=Math.max(...previous.map(x=>x.h)),sup=Math.min(...previous.map(x=>x.l));
      if(b.c>res)add('Breakout rialzista','chart','bullish',i-20,i,res,sup,'Chiusura sopra i massimi delle 20 barre precedenti.',true);
      if(b.c<sup)add('Breakout ribassista','chart','bearish',i-20,i,sup,res,'Chiusura sotto i minimi delle 20 barre precedenti.',true);
    }
  }
  // A pivot is usable only after two subsequent closed bars. No retrodated signals.
  const peaks:number[]=[],troughs:number[]=[];
  for(let i=2;i<bars.length-2;i++){
    const neighbors=[bars[i-2],bars[i-1],bars[i+1],bars[i+2]];
    if(neighbors.every(x=>bars[i].h>x.h))peaks.push(i);
    if(neighbors.every(x=>bars[i].l<x.l))troughs.push(i);
  }
  for(const [pivots,top] of [[peaks,true],[troughs,false]] as [number[],boolean][]){
    for(let j=1;j<pivots.length;j++){
      const a=pivots[j-1],b=pivots[j];if(b-a<4||b-a>40)continue;
      const av=top?bars[a].h:bars[a].l,bv=top?bars[b].h:bars[b].l;
      if(Math.abs(av-bv)/av>.01)continue;
      const middle=bars.slice(a+1,b),neck=top?Math.min(...middle.map(x=>x.l)):Math.max(...middle.map(x=>x.h));
      if(Math.abs(neck-av)/av<.015)continue;
      const known=b+2,invalid=top?Math.max(av,bv):Math.min(av,bv);
      if(bars.slice(b+1,known+1).some(x=>top?x.h>=invalid:x.l<=invalid))continue;
      add(top?'Doppio massimo':'Doppio minimo','chart',top?'bearish':'bullish',a,b,neck,invalid,'Due pivot distanti 4–40 barre, entro 1%, separati da movimento ≥ 1,5%. Ogni pivot richiede due barre successive; conferma sulla neckline.',top?bars[known].c<neck:bars[known].c>neck,known);
    }
  }
  found.sort((a,b)=>b.knownAt-a.knownAt);
  return {version:PATTERN_RULE_VERSION,scannedAt:asOf,available:true,bars:bars.length,rules:patternCatalog.length,reason:null,found};
}
