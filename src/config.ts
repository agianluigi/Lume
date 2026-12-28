import { dec } from './money';
import type { Config, Risk } from './types';
export const fixtureRisk: Risk = { budget:'100', orderEUR:'10', maxAssetBps:3000, maxTotalBps:6000, maxLossEUR:'10', stopBps:500, takeProfitBps:1000, maxHoldHours:24, maxBuysPerDay:3, maxSpreadBps:100 };
export function validate(c: Config): Config {
  if (!['fake','paper','demo','live'].includes(c.mode) || !['daily','selective'].includes(c.style)) throw new Error('Modalità non valida');
  if (c.quote !== 'EUR' || dec(c.initialCash) <= 0n) throw new Error('Valuta/capitale non valido');
  if (!['https://eea.okx.com','https://www.okx.com'].includes(c.host)) throw new Error('Host OKX non ammesso');
  for (const n of [c.feeBps,c.slippageBps]) if (!Number.isInteger(n) || n < 0 || n > 1000) throw new Error('Costi non validi');
  if (!Array.isArray(c.slots) || c.slots.some(s => !/^([01]\d|2[0-3]):[0-5]\d$/.test(s))) throw new Error('Slot non validi');
  if (c.risk) {
    const r = c.risk;
    for (const v of [r.budget,r.orderEUR,r.maxLossEUR]) if (dec(v) <= 0n) throw new Error('Rischio monetario non valido');
    for (const v of [r.maxAssetBps,r.maxTotalBps,r.stopBps,r.takeProfitBps,r.maxSpreadBps]) if (!Number.isInteger(v) || v <= 0 || v > 10000) throw new Error('Soglia rischio non valida');
    if (dec(r.orderEUR) > dec(r.budget) || dec(r.maxLossEUR) > dec(r.budget) || r.maxAssetBps > r.maxTotalBps) throw new Error('Limiti rischio incoerenti');
    if (!Number.isInteger(r.maxBuysPerDay) || r.maxBuysPerDay < 1 || !Number.isFinite(r.maxHoldHours) || r.maxHoldHours <= 0) throw new Error('Durata/frequenza non valida');
  }
  return c;
}
export async function readConfig(fake = false): Promise<Config> {
  const path = await Bun.file('config.local.json').exists() ? 'config.local.json' : 'config.json';
  const c = await Bun.file(path).json();
  if (fake) Object.assign(c, {mode:'fake', risk:fixtureRisk, dailyMultiFrame:false});
  return validate(c);
}
