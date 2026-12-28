import {Store} from '../../src/store';
import {mkdirSync,writeFileSync} from 'node:fs';
const root=process.argv[2];mkdirSync(root+'/state/fake',{recursive:true});
const s=new Store(root+'/state/fake/agent.sqlite');
s.atomic(()=>{s.put('portfolio',{cash:'80',initial:'100',fees:'0',realized:'0',positions:{}});s.put('baton',{runId:'new',at:new Date().toISOString(),status:'completed',portfolio:s.get('portfolio'),equity:'80'});s.event('audit',{message:'new committed together'});writeFileSync(root+'/writing','uncommitted');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0);});
