import { randomUUID } from 'node:crypto';
import { Store } from './store';
export function acquire(store:Store,key='lease'):()=>void {
  const token=randomUUID();
  store.atomic(()=>{
    const prior=store.get<{pid:number;token:string}>(key);
    if(prior) {
      let alive=true;
      try {process.kill(prior.pid,0);} catch(e:any) {if(e.code==='ESRCH') alive=false;}
      if(alive) throw new Error('Un ciclo è già attivo; lock conservato');
      store.event('recovery',{message:'Processo precedente terminato; riconciliazione necessaria'});
    }
    store.put(key,{pid:process.pid,token});
  });
  return ()=>store.atomic(()=>{
    if(store.get<any>(key)?.token===token) store.db.query('DELETE FROM kv WHERE key=?').run(key);
  });
}
