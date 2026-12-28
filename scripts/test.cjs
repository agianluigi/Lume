const {spawnSync}=require('node:child_process');
const {resolve}=require('node:path');
const {existsSync}=require('node:fs');
const local=resolve(__dirname,'../work/runtime/bun-windows-x64/bun.exe');
const command=process.platform==='win32'&&existsSync(local)?local:'bun';
const result=spawnSync(command,['test',...process.argv.slice(2)],{cwd:resolve(__dirname,'..'),stdio:'inherit'});
if(result.error){console.error(result.error.message);process.exit(1);}
process.exit(result.status??1);
