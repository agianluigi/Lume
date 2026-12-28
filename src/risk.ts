import { ASSETS, type Config, type Market, type Portfolio, type Proposal } from './types';
import { dec, mul, bps } from './money';
export function equity(p:Portfolio, items:Market[]): bigint {
  let value=dec(p.cash);
  for (const pos of Object.values(p.positions)) {
    const m=items.find(x=>x.instId===pos.instId);
    if (!m) throw new Error('Quotazione mancante per posizione aperta: '+pos.instId);
    value+=mul(dec(pos.qty),dec(m.bid));
  }
  return value;
}
export function rejection(c:Config,p:Portfolio,items:Market[],o:Proposal,now:number,buys:number):string|null {
  const m=items.find(x=>x.instId===o.instId);
  if (!m || !(ASSETS as readonly string[]).includes(m.asset) || o.instId!==m.asset+'-EUR') return 'Strumento non ammesso';
  if (!['buy','sell'].includes(o.side)) return 'Lato non valido';
  const qty=dec(o.qty), bid=dec(m.bid), ask=dec(m.ask);
  if (qty<=0n || qty<dec(m.min) || qty%dec(m.step)!==0n) return 'Quantità non conforme al lotto/minimo';
  if (!Number.isFinite(m.ts) || now-m.ts>60000 || m.ts>now+5000 || bid<=0n || ask<bid) return 'Prezzo non valido o vecchio';
  if (o.side==='sell') return qty>dec(p.positions[o.instId]?.qty??'0')?'Vendita superiore alla posizione del bot':null;
  const r=c.risk;
  if (!r) return 'Configurazione rischio mancante';
  if (items.some(x=>now-x.ts>60000) || Object.keys(p.positions).some(id=>!items.some(m=>m.instId===id))) return 'Valutazione portafoglio incompleta';
  if ((ask-bid)*10000n>bid*BigInt(r.maxSpreadBps)) return 'Spread eccessivo';
  const cost=mul(qty,ask), slipped=mul(qty,ask+bps(ask,c.slippageBps)), estimated=slipped+bps(slipped,c.feeBps);
  if (estimated>dec(p.cash)) return 'Saldo insufficiente inclusi costi';
  if (estimated>dec(r.orderEUR)) return 'Limite per ordine superato';
  const budget=dec(r.budget), invested=equity(p,items)-dec(p.cash);
  if (invested+estimated>bps(budget,r.maxTotalBps)) return 'Esposizione totale eccessiva';
  if (mul(dec(p.positions[o.instId]?.qty??'0'),ask)+estimated>bps(budget,r.maxAssetBps)) return 'Esposizione per asset eccessiva';
  if (dec(p.initial)-equity(p,items)>=dec(r.maxLossEUR)) return 'Limite di perdita raggiunto: nuovi ingressi bloccati';
  if (buys>=r.maxBuysPerDay) return 'Limite giornaliero ingressi';
  return null;
}
