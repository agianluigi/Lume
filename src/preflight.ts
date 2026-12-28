import { readConfig } from './config';
import { OKX } from './okx';
import { markets } from './market';
import { conservativeFeeBps } from './fees';
try {
  const c=await readConfig();c.mode='live';
  const api=new OKX(c), data=await markets(c);
  const feeBps=await conservativeFeeBps(api,data.items);
  const result={checkedAt:new Date().toISOString(),feeBps,assets:data.items.map(m=>({instId:m.instId,min:m.min,step:m.step,tick:m.tick})),warnings:data.warnings,ordersSent:0};
  await Bun.write('outputs/Preflight-OKX.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}catch(e:any){console.error(e.message);process.exitCode=1;}
