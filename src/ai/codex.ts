import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {PROMPT,schema} from './contract';
export function safeEnvironment(source:NodeJS.ProcessEnv){
 const env:NodeJS.ProcessEnv={};for(const key of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','LOCALAPPDATA','APPDATA','USERPROFILE','HOMEDRIVE','HOMEPATH','PROGRAMDATA','CODEX_HOME'])if(source[key])env[key]=source[key];return env;
}
export function codexArgs(dir:string){
 const args=['exec','--ignore-user-config','--ephemeral','--skip-git-repo-check','--sandbox','read-only','--json','--output-schema',join(dir,'schema.json'),'-o',join(dir,'answer.json'),'-c','approval_policy="never"','-c','web_search="disabled"','-c','project_doc_max_bytes=0','-c','memories.use_memories=false'];
 for(const f of ['shell_tool','apps','plugins','browser_use','browser_use_external','in_app_browser','computer_use','view_image','multi_agent','multi_agent_v2','skill_search','skill_mcp_dependency_install','shell_snapshot'])args.push('--disable',f);
 args.push('--enable','skip_host_skill_discovery','-');return args;
}
export async function runProcess(exe:string,args:string[],cwd:string,input:string,timeoutMs:number){
 return await new Promise<{stdout:string;code:number|null}>((resolve,reject)=>{
  const child=spawn(exe,args,{cwd,env:safeEnvironment(process.env),windowsHide:true,stdio:['pipe','pipe','pipe']});
  let stdout='',stderr='',bytes=0,failure:string|null=null;
  const kill=()=>{if(process.platform==='win32'&&child.pid){const killer=spawn('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});killer.on('error',()=>child.kill());}else child.kill('SIGKILL');};
  const timer=setTimeout(()=>{failure='timeout';kill();},timeoutMs);
  child.stdout.on('data',(b:Buffer)=>{bytes+=b.length;if(bytes>2000000){failure='output_limit';kill();}else stdout+=b.toString();});
  child.stderr.on('data',(b:Buffer)=>{if(stderr.length<16000)stderr+=b.toString();});
  child.stdin.on('error',()=>{});
  child.once('error',()=>{clearTimeout(timer);reject(new Error('cli_unavailable'));});
  child.once('close',code=>{clearTimeout(timer);if(failure)reject(new Error(failure));else if(code!==0)reject(new Error(cliFailure(stderr)));else resolve({stdout,code});});
  child.stdin.end(input);
 });
}
export function cliFailure(stderr:string){
 if(/usage limit|rate.limit|quota exceeded|too many requests/i.test(stderr))return 'cli_quota';
 if(/unauthorized|authentication|not logged in|login required|401/i.test(stderr))return 'cli_auth';
 if(/unexpected argument|unknown feature|unrecognized option/i.test(stderr))return 'cli_arguments';
 if(/connection|dns|network|timed out/i.test(stderr))return 'cli_network';
 return 'cli_failed';
}
export async function callCodex(input:any,dir:string,timeoutMs=120000,runner=runProcess){
 await mkdir(dir,{recursive:true});await writeFile(join(dir,'schema.json'),JSON.stringify(schema));
 const executable=Bun.which('codex');if(!executable)throw new Error('cli_unavailable');
 const result=await runner(executable,codexArgs(dir),dir,PROMPT+'\nDATI JSON:\n'+JSON.stringify(input),timeoutMs);
 let usage:any=null;
 for(const line of result.stdout.split(/\r?\n/)){try{const e=JSON.parse(line);if(e.item&&['command_execution','mcp_tool_call','web_search','file_change'].includes(e.item.type))throw new Error('unexpected_tool');if(e.type==='turn.completed')usage=e.usage;}catch(e:any){if(e.message==='unexpected_tool')throw e;}}
 const text=await readFile(join(dir,'answer.json'),'utf8');if(text.length>32000)throw new Error('output_limit');
 let answer;try{answer=JSON.parse(text);}catch{throw new Error('invalid_json');}
 return {answer,usage:usage?{input_tokens:usage.input_tokens??null,output_tokens:usage.output_tokens??null,cached_input_tokens:usage.cached_input_tokens??null}:null,provider:'Codex CLI',model:'default CLI (non imposto)'};
}
