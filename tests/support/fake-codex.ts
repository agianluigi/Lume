import {writeFileSync} from 'node:fs';
const [scenario,...args]=process.argv.slice(2);
writeFileSync('brain-pid',String(process.pid));
const input=JSON.parse((await Bun.stdin.text()).split('\nDATI JSON:\n')[1]);
if(scenario==='timeout'){await new Promise(()=>{});}
const answer:any={inputId:input.inputId,summary:'Cervello finto',assets:input.assets.map((a:any)=>({instId:a.instId,action:'BUY',regime:'trend',evidenceIds:['ohlcv'],reason:'Fixture',invalidation:'Fixture',risks:['Fixture']}))};
if(scenario==='missing')delete answer.assets[0].action;
if(scenario==='negative')answer.assets[0].amount=-10;
if(scenario==='lowercase')answer.assets[0].instId=answer.assets[0].instId.toLowerCase();
writeFileSync(args[args.indexOf('-o')+1],scenario==='truncated'?'{"inputId":':JSON.stringify(answer));
console.log(JSON.stringify({type:'turn.completed',usage:{input_tokens:0,output_tokens:0}}));
