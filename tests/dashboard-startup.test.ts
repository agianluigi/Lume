import {test,expect} from 'bun:test';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';

test('dashboard starts polling despite an existing non-configurable global e',()=>{
 const source=readFileSync(new URL('../dashboard/public/app.js',import.meta.url),'utf8');
 let requests=0,intervals=0;
 const element={value:'live',addEventListener(){}};
 const sandbox:any={document:{querySelector:()=>element,querySelectorAll:()=>[],addEventListener(){}},
  AbortSignal:{timeout:()=>undefined},fetch:()=>{requests++;return new Promise(()=>{});},setInterval:()=>{intervals++;}};
 Object.defineProperty(sandbox,'e',{value:'existing browser global',configurable:false,writable:false});
 const context=createContext(sandbox);
 expect(()=>runInContext(source,context)).not.toThrow();
 expect(requests).toBe(1);expect(intervals).toBe(1);
 expect(sandbox.e).toBe('existing browser global');
 expect(runInContext('typeof renderAI',context)).toBe('undefined');
});
