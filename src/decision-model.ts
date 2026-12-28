import type {DecisionProfile,Market} from './types';
import {scanPatterns} from './patterns';
export const DEFAULT_PROFILE:DecisionProfile={version:'weighted-patterns-v1',weights:{trend:35,momentum:25,candles:20,chart:20},buyThreshold:75,sellThreshold:75};
export const features=[
  {key:'trend',name:'Trend',id:1,help:'BUY quando prezzo > media 20 > media 50; SELL nella sequenza inversa. Altrimenti zero.'},
  {key:'momentum',name:'Momentum',id:2,help:'Confronta la chiusura con quattro barre prima: aumento vota BUY, diminuzione SELL.'},
  {key:'candles',name:'Pattern di candele',id:26,help:'Vota solo con pattern confermati nelle ultime tre barre e non invalidati. Segnali opposti si annullano; più pattern non moltiplicano il peso.'},
  {key:'chart',name:'Pattern del grafico',id:27,help:'Doppio massimo/minimo o breakout di 20 barre. Serve conferma e nessuna invalidazione. Segnali opposti si annullano.'}
];
export function validateProfile(p:DecisionProfile){
  if(!p||typeof p.version!=='string'||p.version.length>80||!p.weights||Object.keys(p.weights).sort().join()!==features.map(f=>f.key).sort().join()||features.some(f=>!Number.isFinite(p.weights[f.key])||p.weights[f.key]<0||p.weights[f.key]>100)||Math.abs(Object.values(p.weights).reduce((a,b)=>a+b,0)-100)>1e-6||![p.buyThreshold,p.sellThreshold].every(x=>Number.isFinite(x)&&x>=51&&x<=100))throw new Error('Pesi: quattro valori fra 0 e 100, totale 100; soglie fra 51 e 100.');
  return p;
}
export function evaluate(m:Market,profile:DecisionProfile,now:number){
  validateProfile(profile);
  const scan=scanPatterns(m,now),v=m.candles.filter(c=>c.ts+m.barMs<=now).map(c=>Number(c.close)),last=m.candles.at(-1);
  const ready=!!last&&last.ts+m.barMs<=now&&now-last.ts<=m.barMs*2.5&&v.length>=50&&v.every(x=>Number.isFinite(x)&&x>0)&&scan.available;
  const avg=(n:number)=>v.slice(-n).reduce((s,x)=>s+x,0)/n;
  const trend=v.at(-1)!>avg(20)&&avg(20)>avg(50)?1:v.at(-1)!<avg(20)&&avg(20)<avg(50)?-1:0;
  const momentum=Math.sign(v.at(-1)!-v.at(-5)!);
  const vote=(family:string)=>{const active=scan.found.filter(p=>p.family===family&&p.active);const up=active.some(p=>p.direction==='bullish'),down=active.some(p=>p.direction==='bearish');return up===down?0:up?1:-1;};
  const signals:Record<string,number>={trend,momentum,candles:vote('candles'),chart:vote('chart')};
  const contributions=features.map(f=>({...f,weight:profile.weights[f.key],signal:ready?signals[f.key]:0,buy:ready&&signals[f.key]>0?profile.weights[f.key]:0,sell:ready&&signals[f.key]<0?profile.weights[f.key]:0}));
  const buy=contributions.reduce((s,f)=>s+f.buy,0),sell=contributions.reduce((s,f)=>s+f.sell,0);
  const decision=ready&&buy>=profile.buyThreshold?'BUY':ready&&sell>=profile.sellThreshold?'SELL':'HOLD';
  return {instId:m.instId,at:now,profile,ready,buy,sell,decision,contributions,scan,reason:ready?`${decision}: BUY ${buy}/${profile.buyThreshold}, SELL ${sell}/${profile.sellThreshold}; profilo ${profile.version}`:'HOLD: candele incomplete, non valide o scadute'};
}
