// Optional build-only compatibility patch for the quick editor, never TeXlyre itself.
// Fail closed if the locked BusyTeX release changes or the exact timer is not found.
import {readFileSync} from 'node:fs';
export function buildCompileMs(value='0'){
 if(value==='0')return 180000;
 if(value==='1')return 600000;
 throw Error('RHMATH_LONG_COMPILE must be 0 or 1');
}
export function patchCompileTimeout(source,version,ms){
 if(version!=='1.4.1'||ms!==600000)throw Error('Unexpected BusyTeX version or timeout');
 const pattern=/(\bsetTimeout\(\s*\(\)\s*=>\s*\{\s*reject\(new Error\((['"])Compilation timeout\2\)\);?\s*\}\s*,\s*)180000(\s*\))/g;
 const matches=[...source.matchAll(pattern)];
 if(matches.length!==1||!source.includes('compileWithWorker'))throw Error('BusyTeX compilation timeout signature changed; refusing patch');
 return source.replace(pattern,(_match,start,_quote,end)=>start+String(ms)+end);
}
export function timeoutPlugin(ms,readVersion){
 let patched=0;
 return {name:'rhmath-busytex-long-compile',enforce:'pre',apply:'build',
  buildStart(){patched=0;if(readVersion()!=='1.4.1')throw Error('Unexpected BusyTeX version')},
  transform(code,id){
   if(!/\/node_modules\/texlyre-busytex\/dist\/index\.js$/.test(id.replace(/\\/g,'/')))return null;
   const result=patchCompileTimeout(code,readVersion(),ms);
   patched++;
   if(patched!==1)throw Error('BusyTeX entry patched more than once');
   return {code:result,map:null};
  },
  buildEnd(error){if(!error&&patched!==1)throw Error('Long compile requested but no BusyTeX entry was patched')}
 };
}
export default function config(){
 const ms=buildCompileMs(process.env.RHMATH_LONG_COMPILE??'0');
 const readVersion=()=>JSON.parse(readFileSync(new URL('../node_modules/texlyre-busytex/package.json',import.meta.url),'utf8')).version;
 // CodeMirror extensions require shared class/facet identities.
 const dedupe=['codemirror','@codemirror/state','@codemirror/view','@codemirror/language','@codemirror/autocomplete','@codemirror/commands','@codemirror/lint','@codemirror/search','@lezer/common','@lezer/lr','@lezer/highlight'];
 return {resolve:{dedupe},define:{__RHMATH_COMPILE_MS__:JSON.stringify(ms)},plugins:ms===600000?[timeoutPlugin(ms,readVersion)]:[]};
}
