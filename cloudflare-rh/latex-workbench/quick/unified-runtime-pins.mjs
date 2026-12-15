// 固定于 main 实际验收 run 47843132072；升级必须重新全量验收。
export const RELEASE='texlyre-busytex-assets-v1.4.1-rhmath-zh-v1';
export const PREFIX='/texlyre/core/busytex/';
export const ASSETS=Object.freeze(Object.fromEntries(Object.entries({
  "busytex_worker.js": {
    "bytes": 3123,
    "sha256": "80eca56a2eb015bdfbebff26e539dd793407b73b6c1cd351170e6fdb6e17c39a"
  },
  "busytex_pipeline.js": {
    "bytes": 37112,
    "sha256": "60dd3820d4ce38423d53ce618f3554f8bedcbf0f340e4e2a55739fc87c4f827d"
  },
  "busytex.js": {
    "bytes": 271047,
    "sha256": "875b87795162cb26b15bd93cffa2e8739bcb900d623ab904029b39402508a1a4"
  },
  "busytex.wasm": {
    "bytes": 32507525,
    "sha256": "8d1988fc58cd1611c3cbd6bd986c3e607e5ff44f1d94252207ff7aae4cee72e0"
  },
  "texlive-basic.js": {
    "bytes": 2091651,
    "sha256": "d4abc2e93a1ae33099107c6ad8a61813978cd44036a95697db2f2365a393c283"
  },
  "texlive-basic.data": {
    "bytes": 92785062,
    "sha256": "ccb35d98d77cbaf988e1481f8538709f72166196785cf6b8785eabe6c8fb2993"
  },
  "texlive-recommended.js": {
    "bytes": 3929114,
    "sha256": "4354ad2040462400ca856e595cec970509c95f8d2ac87fb3e06e0e17ffc9033a"
  },
  "texlive-recommended.data": {
    "bytes": 201197697,
    "sha256": "7a912aa15f9e534b1948566771bf2510ca704fab3c3fdece7f75bc6558525a92"
  },
  "texlive-extra.js": {
    "bytes": 7345232,
    "sha256": "6c935b358ababde879aa2c62b48601d6e6be4ee7f3f9ed86c7f49136b803d618"
  },
  "texlive-extra.data": {
    "bytes": 341568560,
    "sha256": "9ae117b8fd7eacc13430296278d63603070f083c6f1e647937a6866874c726ae"
  },
  "biber.js": {
    "bytes": 1069103,
    "sha256": "f097b241ec1dfaff8c43b7c3e242a85c535d4a24b6252288da869d1a8b465c08"
  },
  "biber.wasm": {
    "bytes": 9644474,
    "sha256": "6c2ddccf3b95e06b419d4aee5f88ef10ddec658ce760fabb34d7145371ff18c5"
  },
  "biber.data": {
    "bytes": 21079910,
    "sha256": "9ea1357e6180477479b5edfe17538ba655ebebc03142a195d85fb1d47899df21"
  },
  "texlive-rhmath-zh.js": {
    "bytes": 2897015,
    "sha256": "8996e6cb64fa432c3a74b8a4ca3aee276ed464d2e6fb664585618d611b6fce8a"
  },
  "texlive-rhmath-zh.data": {
    "bytes": 138434000,
    "sha256": "9b8ef339713b5843b79db36012d809241859b61f2467477e220dc90d32517995"
  }
}).map(([name,meta])=>[name,Object.freeze(meta)])));
export const objectKey=name=>RELEASE+'/'+ASSETS[name].sha256+'/'+name;
export function bridgeReport(){
 return {schema:1,kind:'rhmath-chinese-overlay',resourceRoot:'/texmf/texmf-dist/',runtime:RELEASE,assets:Object.fromEntries(['texlive-rhmath-zh.js','texlive-rhmath-zh.data'].map(name=>[name,ASSETS[name]]))};
}

// Isolated candidate profile, never a production release selector.
export const CAPACITY_PREVIEW_RELEASE='texlyre-busytex-assets-v1.4.1-rhmath-zh-capacity1g-exp-v2';
// Upstream archive audit 48975343298: worker imports this wrapper even before bibliography compilation.
// The legacy 15-object release remains immutable; only this new preview version includes it.
export const CAPACITY_PREVIEW_ASSETS=Object.freeze({...ASSETS,
 'busytex_biber.js':Object.freeze({bytes:3688,sha256:'e1a3ff55a120e392d3a7ef27f1bff1978c7a9d5978999296e39e1cfeac01d923'}),
 'busytex.js':Object.freeze({bytes:271048,sha256:'0a2d57a5801e6600aba9a66f3700297204c48f4213d2ca3b00d17d7f5f0cde08'}),
 'busytex.wasm':Object.freeze({bytes:32504998,sha256:'9c80dded59647dadc5f20ce6e59d4153337dbe4d40180d0410fbd9133df6a06c'})
});
export const capacityPreviewObjectKey=name=>{
 if(!Object.hasOwn(CAPACITY_PREVIEW_ASSETS,name))throw Error('未知预览资源');
 return CAPACITY_PREVIEW_RELEASE+'/'+CAPACITY_PREVIEW_ASSETS[name].sha256+'/'+name;
};
// Proposed production resources have their own immutable namespace and URL prefix.
// No existing session selector or public route is activated by these declarations.
export const CAPACITY_PRODUCTION_RELEASE='texlyre-busytex-assets-v1.4.1-rhmath-zh-capacity1g-v1';
export const CAPACITY_PRODUCTION_PREFIX=PREFIX+'capacity1g-v1/';
export const CAPACITY_PRODUCTION_ASSETS=CAPACITY_PREVIEW_ASSETS;
export function capacityProductionObjectKey(name){
 if(!Object.hasOwn(CAPACITY_PRODUCTION_ASSETS,name))throw Error('未知正式候选资源');
 return CAPACITY_PRODUCTION_RELEASE+'/'+CAPACITY_PRODUCTION_ASSETS[name].sha256+'/'+name;
}
export function capacityProductionReport(){
 return {...bridgeReport(),runtime:CAPACITY_PRODUCTION_RELEASE};
}
export const CAPACITY_PRODUCTION_QUERY='?rhmath-runtime=capacity1g-v1';
export const CAPACITY_PREVIEW_QUERY='?rhmath-runtime=capacity1g';
export const isCapacityPreviewOrigin=origin=>typeof origin==='string'&&/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.rhmath\.pages\.dev$/.test(origin);
export function sessionRuntime(location){
 if(location?.origin==='https://rhmath.pages.dev'&&location.search===CAPACITY_PRODUCTION_QUERY)return CAPACITY_PRODUCTION_RELEASE;
 return isCapacityPreviewOrigin(location?.origin)&&location.search===CAPACITY_PREVIEW_QUERY?CAPACITY_PREVIEW_RELEASE:RELEASE;
}
export function runtimeResourcePrefix(runtime){
 if(runtime===CAPACITY_PRODUCTION_RELEASE)return CAPACITY_PRODUCTION_PREFIX;
 if(runtime===RELEASE||runtime===CAPACITY_PREVIEW_RELEASE)return PREFIX;
 throw Error('未知编译内核版本');
}
export function runtimeSessionQuery(runtime){
 if(runtime===CAPACITY_PRODUCTION_RELEASE)return CAPACITY_PRODUCTION_QUERY;
 if(runtime===CAPACITY_PREVIEW_RELEASE)return CAPACITY_PREVIEW_QUERY;
 if(runtime===RELEASE)return '';
 throw Error('未知编译内核版本');
}
export function capacityPreviewReport(){
 return {...bridgeReport(),runtime:CAPACITY_PREVIEW_RELEASE};
}

// 握手仅认证清单格式和固定标识，不证明实际下载字节或编译成功。
export function validateBridgeReport(report,assets=ASSETS,release=RELEASE){
 const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const keys=(x,names)=>record(x)&&Object.keys(x).length===names.length&&names.every(name=>Object.hasOwn(x,name));
 const identity=(value,pin)=>keys(value,['bytes','sha256'])&&value.bytes===pin.bytes&&value.sha256===pin.sha256;
 const names=['texlive-rhmath-zh.js','texlive-rhmath-zh.data'];
 if(!record(report)||report.schema!==1||report.kind!=='rhmath-chinese-overlay'||report.resourceRoot!=='/texmf/texmf-dist/'||!keys(report.assets,names)||!names.every(name=>identity(report.assets[name],assets[name])))throw Error('统一中文补充包版本不匹配');
 if(Object.hasOwn(report,'runtime')){
  if(!keys(report,['schema','kind','resourceRoot','runtime','assets'])||report.runtime!==release)throw Error('统一生产资源清单版本不匹配');
  return 'fixed-runtime';
 }
 if(!keys(report,['schema','kind','status','nativeImage','resourceRoot','baseLoader','packageDatabaseSha256','packages','files','required','assets'])||report.status!=='candidate-not-compiled'||!identity(report.baseLoader,assets['texlive-extra.js']))throw Error('统一候选资源清单或基础加载器版本不匹配');
 return 'candidate-build';
}

// Local build reports are evidence of packaging only. A publicly served session
// must not accept a candidate build report without the exact fixed runtime.
export function validateSessionBridgeReport(report,location){
 const runtime=sessionRuntime(location);
 const mode=runtime===CAPACITY_PREVIEW_RELEASE
  ?validateBridgeReport(report,CAPACITY_PREVIEW_ASSETS,runtime)
  :runtime===CAPACITY_PRODUCTION_RELEASE?validateBridgeReport(report,CAPACITY_PRODUCTION_ASSETS,runtime):validateBridgeReport(report);
 if(mode==='fixed-runtime')return runtime;
 let loopback=false;
 try{
  const url=new URL(location?.origin);
  loopback=url.origin===location.origin&&['http:','https:'].includes(url.protocol)
   &&['127.0.0.1','localhost','[::1]'].includes(url.hostname);
 }catch{}
 if(runtime!==RELEASE||!loopback)throw Error('公网或独立预览必须使用固定内核版本清单；本地构建清单不得用于发布');
 return runtime;
}
