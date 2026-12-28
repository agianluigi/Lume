import { Store } from './store';
import type { Result } from './types';
export async function notify(store:Store,result:Result) {
  if(result.mode==='fake')return;
  const token=process.env.TELEGRAM_BOT_TOKEN,chat=process.env.TELEGRAM_CHAT_ID;
  if(!token||!chat)return;
  const key='notification:'+result.mode+':'+result.runId;
  if(!store.get<any>(key)) store.put(key,{text:`${result.mode.toUpperCase()} | ${result.runId}\n${result.style} — ${result.status}\nPatrimonio bot: ${result.equity} EUR\nOperazioni/proposte: ${result.orders.length}\n${result.messages.join('\n')}`.slice(0,3500),tries:0,sent:false});
  const pending=store.db.query("SELECT key,value FROM kv WHERE key LIKE 'notification:%'").all() as any[];
  for(const row of pending) {
    const entry=JSON.parse(row.value);if(entry.sent||entry.tries>=5)continue;
    entry.tries++;
    try {
      const response=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text:entry.text}),signal:AbortSignal.timeout(10000)});
      const body=await response.json() as any;
      if(!response.ok||body.ok!==true)throw new Error('not delivered');
      entry.sent=true;
    } catch {store.event('notification_error',{runId:result.runId,message:'Telegram non confermato; possibile doppia notifica al retry'});}
    store.put(row.key,entry);
  }
}
