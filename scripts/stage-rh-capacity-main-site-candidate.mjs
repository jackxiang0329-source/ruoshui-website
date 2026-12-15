// 仅用于隔离CI工作副本；生产固定资源文件在Git中保持原样。
import {createHash} from 'node:crypto';
import {lstat,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
export const CONTROL_RELEASE='texlyre-busytex-assets-v1.4.1-rhmath-zh-v1';
export const CANDIDATE_RELEASE='texlyre-busytex-assets-v1.4.1-rhmath-zh-capacity768-candidate1';
export const CONTROL=Object.freeze({
 'busytex.js':{bytes:271047,sha256:'875b87795162cb26b15bd93cffa2e8739bcb900d623ab904029b39402508a1a4'},
 'busytex.wasm':{bytes:32507525,sha256:'8d1988fc58cd1611c3cbd6bd986c3e607e5ff44f1d94252207ff7aae4cee72e0'}
});
export const CANDIDATE=Object.freeze({
 'busytex.js':{bytes:271047,sha256:'d0a058a938a76f42511d2bdff370fc9bb24f94007ad471366441ee1ea0e8371f'},
 'busytex.wasm':{bytes:32504837,sha256:'73565ceb83586759edc161fb0374379412a72651eb166ac50003998afb4e0466'}
});
export const SOURCE_CHECKOUT='21f788dc1a8d3adc2cd419e00addee7a404900eb';
export function validateCandidateReport(report){
 if(report?.schema!=='rhmath-busytex-capacity-candidate/1'||report.checkout!==SOURCE_CHECKOUT||report.sourceCommit!=='d45c17bf9e9cff60b1092024730561b51777d453'||report.emscripten!=='5.0.4')throw Error('候选来源不匹配');
 const m=report.memory?.memories;
 if(report.memory?.status!=='declared'||!Array.isArray(m)||m.length!==1||m[0].origin!=='defined'||m[0].minimumBytes!==67108864||m[0].maximumBytes!==805306368||m[0].shared!==false)throw Error('候选内存声明不匹配');
 for(const [name,pin] of Object.entries(CANDIDATE))if(report.files?.[name]?.bytes!==pin.bytes||report.files?.[name]?.sha256!==pin.sha256)throw Error('候选报告资源身份不匹配：'+name);
}
function replaceOnce(text,from,to){
 if(text.split(from).length!==2)throw Error('固定资源源文件已变化：'+from);
 return text.replace(from,to);
}
export function candidatePins(source){
 let next=replaceOnce(source,CONTROL_RELEASE,CANDIDATE_RELEASE);
 for(const [name,pin] of Object.entries(CONTROL)){
  const target=CANDIDATE[name];
  const old=JSON.stringify(name)+': {\n    "bytes": '+pin.bytes+',\n    "sha256": "'+pin.sha256+'"\n  }';
  const replacement=JSON.stringify(name)+': {\n    "bytes": '+target.bytes+',\n    "sha256": "'+target.sha256+'"\n  }';
  next=replaceOnce(next,old,replacement);
 }
 return next;
}
async function exactFile(path,pin){
 const info=await lstat(path);if(!info.isFile()||info.size!==pin.bytes)throw Error('候选文件类型或长度错误');
 const bytes=await readFile(path);if(bytes.length!==pin.bytes||createHash('sha256').update(bytes).digest('hex')!==pin.sha256)throw Error('候选实际摘要不匹配');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.RHMATH_CAPACITY_ISOLATED_CI!=='1'||process.argv.length!==3)throw Error('仅允许明确的隔离CI候选验收');
 const input=resolve(process.argv[2]),manifest=join(input,'candidate.json'),info=await lstat(manifest);
 if(!info.isFile()||info.size>65536)throw Error('候选报告异常');
 validateCandidateReport(JSON.parse(await readFile(manifest,'utf8')));
 for(const [name,pin] of Object.entries(CANDIDATE))await exactFile(join(input,name),pin);
 const pins=fileURLToPath(new URL('../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs',import.meta.url));
 const text=await readFile(pins,'utf8');
 await writeFile(pins,candidatePins(text));
 console.log('PASS: exact previously compiled 768MiB candidate bytes; isolated checkout pins changed; no production promotion');
}
