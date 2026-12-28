import { OKX } from './okx';
import type { Market } from './types';
export async function conservativeFeeBps(api:OKX, items:Market[]):Promise<number> {
  if(!items.length) throw new Error('Nessuno strumento per verificare le commissioni');
  let maximum=0;
  for(const m of items) {
    const data=(await api.request('GET','/api/v5/account/trade-fee?instType=SPOT&instId='+encodeURIComponent(m.instId)))[0];
    const rate=Number(data?.taker);
    if(data?.taker==null || data.taker==='' || !Number.isFinite(rate) || Math.abs(rate)>0.1) throw new Error('Commissione taker non verificabile: '+m.instId);
    maximum=Math.max(maximum,Math.ceil(Math.max(0,-rate)*10000));
    await Bun.sleep(450);
  }
  return maximum;
}
