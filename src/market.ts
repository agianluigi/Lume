import { ASSETS, type Config, type Market } from './types';
async function get(host: string, path: string) {
  const response = await fetch(host + path, {signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error(`OKX pubblico HTTP ${response.status}`);
  const body = await response.json() as any;
  if (body.code !== '0' || !Array.isArray(body.data)) throw new Error('Risposta OKX pubblica non valida');
  return body.data;
}
export async function markets(c: Config, now = Date.now()): Promise<{items:Market[]; warnings:string[]}> {
  if (c.mode === 'fake') return {items:ASSETS.map((asset,i) => ({instId:asset+'-EUR',asset,bid:String(100+i),ask:String(100.01+i),ts:now,step:'0.000001',min:'0.000001',barMs:3600000,candles:Array.from({length:60},(_,j)=>({ts:Math.floor(now/3600000)*3600000-(60-j)*3600000,open:String(79.8+j*.3+i),close:String(80+j*.3+i),high:String(81+j*.3+i),low:String(79+j*.3+i),volume:'100'}))})),warnings:['Dati sintetici offline: nessuna quotazione reale.']};
  const instruments = await get(c.host, '/api/v5/public/instruments?instType=SPOT');
  const items: Market[] = [], warnings: string[] = [];
  for (const asset of ASSETS) {
    const instId = asset + '-' + c.quote;
    const instrument = instruments.find((x:any)=>x.instId === instId && x.state === 'live');
    if (!instrument) { warnings.push(instId+': coppia EUR non disponibile, nessuna conversione automatica.'); continue; }
    try {
      const bar = c.style === 'daily' ? '1H' : '4H';
      const [tickers, candles] = await Promise.all([get(c.host,'/api/v5/market/ticker?instId='+instId),get(c.host,'/api/v5/market/candles?instId='+instId+'&bar='+bar+'&limit=100')]);
      let entryFrames:Market['entryFrames'];
      if(c.style==='daily'&&c.dailyMultiFrame){
        const extra=await Promise.allSettled(['4H','15m'].map(interval=>get(c.host,'/api/v5/market/candles?instId='+instId+'&bar='+interval+'&limit=100')));
        const parse=(r:PromiseSettledResult<any[]>)=>r.status==='fulfilled'?r.value.filter((x:any)=>x[8]==='1').map((x:any)=>({ts:Number(x[0]),open:x[1],close:x[4],high:x[2],low:x[3],volume:x[5]})).sort((a:any,b:any)=>a.ts-b.ts):[];
        entryFrames={context:parse(extra[0]),timing:parse(extra[1])};
        if(extra.some(r=>r.status==='rejected'))warnings.push(instId+': conferma 4H/15m indisponibile; nuovi ingressi bloccati');
      }
      const t = tickers[0];
      items.push({instId,asset,entryFrames,bid:t.bidPx,ask:t.askPx,ts:Number(t.ts),step:instrument.lotSz,tick:instrument.tickSz,min:instrument.minSz,barMs:c.style === 'daily'?3600000:14400000,candles:candles.filter((x:any)=>x[8]==='1').map((x:any)=>({ts:Number(x[0]),open:x[1],close:x[4],high:x[2],low:x[3],volume:x[5]})).sort((a:any,b:any)=>a.ts-b.ts)});
    } catch { warnings.push(instId+': dati indisponibili, escluso dal ciclo.'); }
  }
  return {items,warnings};
}
