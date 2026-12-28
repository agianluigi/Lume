import { readConfig } from './config';
import { OKX } from './okx';

// Read-only connection check: never invokes the order execution engine.
try {
  const config = await readConfig();
  config.mode = 'live';
  const api = new OKX(config);
  const account = (await api.account())[0];
  const balances = (await api.balance())[0];
  const pending = await api.openOrders();
  const eur = balances?.details?.find((row: any) => row.ccy === 'EUR');
  const result = {
    checkedAt: new Date().toISOString(),
    authenticated: Boolean(account?.uid),
    host: config.host,
    accountLevel: account?.acctLv ?? null,
    permissions: account?.perm ?? null,
    eurTradingAvailable: eur?.availBal || '0',
    openSpotOrders: pending.length,
    configuredBotBudgetEUR: config.risk?.budget ?? null,
    ordersSent: 0,
  };
  await Bun.write('outputs/Verifica-OKX.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} catch (error: any) {
  console.error(error.message ?? 'Verifica OKX non riuscita');
  process.exitCode = 1;
}
