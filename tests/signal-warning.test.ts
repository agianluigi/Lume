import {test,expect} from 'bun:test';
import {readFileSync} from 'node:fs';
const js=readFileSync('dashboard/public/workspace.js','utf8');
const warning=new Function(js.slice(js.indexOf('function signalWarning'),js.indexOf('async function refreshTutor'))+'return signalWarning')();
const now=Date.now(),barMs=14400000;
const asset={instId:'BTC-EUR',ts:now,barMs,candles:[{ts:now-barMs-5000}]};
const state={available:true,assets:[asset],snapshotAt:new Date(now).toISOString(),last:{status:'reconciliation_required'},health:{ok:false,issues:['cycle_failed','reconciliation_required']}};
const d={instId:asset.instId,at:now,ready:true,buy:0,sell:65};
test('order reconciliation alone does not expire current technical signals',()=>{
 expect(warning(state,d,now)).toBe('');
 expect(warning({...state,health:{ok:true,issues:[]}},d,now)).toBe('');
});
test('reconciliation cannot hide stale ticker, candles, broken archive or missing worker',()=>{
 for(const patch of [{ts:now-120001},{ts:now+6000},{candles:[]},{instId:'ETH-EUR'}])
   expect(warning({...state,assets:[{...asset,...patch}]},d,now)).toBeTruthy();
 for(const issue of ['archive_corrupt','worker_stale','market_stale','checkpoint_pending'])
   expect(warning({...state,health:{ok:false,issues:[...state.health.issues,issue]}},d,now)).toBeTruthy();
 expect(warning(state,{...d,at:now-120001},now)).toBeTruthy();
 expect(warning(state,{...d,ready:false},now)).toBeTruthy();
});
