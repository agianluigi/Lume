import { mock } from 'bun:test';
import { Store } from '../../src/store';
import { markets } from '../../src/market';
import { initial } from '../../src/ledger';
import { writeFileSync } from 'node:fs';
const [root,url,scenario,runId='same-slot']=process.argv.slice(2);
const c=await Bun.file(root+'/config.json').json();
process.env.OKX_DEMO_API_KEY='fake-key';process.env.OKX_DEMO_SECRET='fake-secret';process.env.OKX_DEMO_PASSPHRASE='fake-passphrase';
const nativeFetch=globalThis.fetch;
globalThis.fetch=((input:any,init:any)=>{
  const u=new URL(String(input));
  if(u.origin!=='https://eea.okx.com')throw new Error('Network isolation: outbound blocked');
  return nativeFetch(url+u.pathname+u.search,init);
}) as any;
if(scenario==='late-slot'){
  Date.now=()=>Date.parse('2026-11-14T21:05:00Z'); // 22:05 Rome
  process.argv=[process.argv[0],'cli','once','--fake','--slot','21:40'];
  await import('../../src/cli');
}else{
  const now=Date.now();
  const items=(await markets({...c,mode:'fake'},now)).items.slice(0,1);
  items[0].tick='0.01';
  const valid={instId:'BTC-EUR',side:'buy',qty:'0.09',reason:'Decisione finta ripetibile',signal:'one-fixed-signal'};
  const bad:Record<string,unknown>={missing:{instId:'BTC-EUR',side:'buy',reason:'Campo quantità assente',signal:'bad'},negative:{...valid,qty:'-0.09'},lowercase:{...valid,instId:'btc-eur'}};
  if(scenario==='stale-ticker')items[0].ts=now-180000;
  if(scenario==='gap'){items[0].bid='85';items[0].ask='85.01';}
  if(scenario==='local-exit'){items[0].bid='90';items[0].ask='90.01';}
  const realStrategy=await import('../../src/strategy');
  mock.module('../../src/strategy',()=>({...realStrategy,proposals:()=>{
    if(scenario==='truncated'||scenario==='truncated-protection')return JSON.parse('{"orders":[');
    return [bad[scenario]??valid];
  }}));
  const { external }=await import('../../src/external');
  const store=new Store(root+'/agent.sqlite');
  if(scenario==='truncated-protection'){
    store.put('portfolio',{...initial(c),cash:'91',positions:{'BTC-EUR':{instId:'BTC-EUR',qty:'0.09',cost:'9',opened:now-3600000,style:'daily',stopBps:500,takeProfitBps:1000,maxHoldHours:24}}});
    items[0].bid='90';items[0].ask='90.01';
  }
  if(scenario==='baton-kill'){
    const original=store.put.bind(store);
    store.put=(key,value)=>{
      if(key!=='baton')return original(key,value);
      store.atomic(()=>{
        original(key,value);
        writeFileSync(root+'/baton-writing','transaction not committed');
        // Parent kills this PID while the replacement is in the uncommitted WAL.
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0);
      });
    };
  }
  try{
    const result=await external(store,{...c,mode:'demo'},items,runId,now,true);
    await Bun.write(root+'/result-'+scenario+'.json',JSON.stringify(result));
    console.log(JSON.stringify({status:result.status,messages:result.messages}));
  }catch(e:any){console.error(e.message);process.exitCode=1;}finally{store.close();}
}
