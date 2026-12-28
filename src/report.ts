import { mkdir,rename } from 'node:fs/promises';
import type { Result } from './types';
export async function report(result:Result) {
  await mkdir('outputs/reports',{recursive:true});
  const name=result.runId.replace(/[^a-zA-Z0-9-]/g,'_')+'-'+result.mode;
  const path='outputs/reports/'+name+'.md';
  const body=`# Resoconto agente crypto\n\nData: ${result.at}\n\nModalità: **${result.mode}**, strategia: **${result.style}**, stato: ${result.status}.\n\nCapitale iniziale: ${result.portfolio.initial} EUR. Liquidità: ${result.portfolio.cash} EUR. Patrimonio del bot: ${result.equity} EUR.\n\nP&L realizzato: ${result.portfolio.realized} EUR. Commissioni: ${result.portfolio.fees} EUR.\n\n## Operazioni e proposte\n\n\`\`\`json\n${JSON.stringify(result.orders,null,2)}\n\`\`\`\n\n## Osservazioni\n\n${result.messages.map(x=>'- '+x).join('\n')||'Nessuna anomalia segnalata.'}\n\n## Posizioni e piano conservato\n\n\`\`\`json\n${JSON.stringify(result.portfolio.positions,null,2)}\n\`\`\`\n\n## Limiti e conoscenze\n\nBaseline sperimentale, non validata per redditività. Nessuna integrazione X, nessuna analisi causale dei post Musk, nessuna modifica automatica della strategia. I risultati di un ciclo non dimostrano valore predittivo. Le posizioni mantengono il piano iniziale. Il processo deve essere attivo per controllare le uscite; non sono inseriti stop protettivi permanenti sull'exchange. Gli eseguiti simulati non riproducono la coda del book.\n`;
  const temp=path+'.'+process.pid+'.tmp';await Bun.write(temp,body);await rename(temp,path);
  return path;
}
