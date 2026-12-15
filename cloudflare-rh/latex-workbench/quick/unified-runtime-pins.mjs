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

// Local unsigned-by-version build metadata is accepted only on exact
// loopback origins. Host aliases, LAN addresses and public deployments must
// provide the pinned runtime identity. This is a deployment policy, not
// authentication of the server or verification of the delivered asset bytes.
export function localOverlayOrigin(origin){
 if(typeof origin!=='string')return false;
 try{
  const url=new URL(origin);
  return url.origin===origin&&['http:','https:'].includes(url.protocol)&&
   ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 }catch{return false}
}
export function validateBrowserOverlayReport(report,origin){
 return validateOverlayReport(report,{allowLocalBuild:localOverlayOrigin(origin)});
}

// Both supported report formats bind the exact same supplement assets.
// Only the local build report may omit the runtime ID; deployed readiness
// always requires it. This checks metadata, not the delivered asset bytes.
export function validateOverlayReport(report,{allowLocalBuild=false}={}){
 const names=['texlive-rhmath-zh.js','texlive-rhmath-zh.data'];
 if(!report||report.schema!==1||report.kind!=='rhmath-chinese-overlay'||report.resourceRoot!=='/texmf/texmf-dist/')throw Error('统一中文资源清单格式不匹配');
 const local=allowLocalBuild===true&&!Object.hasOwn(report,'runtime')&&report.status==='candidate-not-compiled';
 if(!local&&report.runtime!==RELEASE)throw Error('统一中文资源版本不匹配');
 if(!report.assets||Object.keys(report.assets).length!==names.length||names.some(name=>!Object.hasOwn(report.assets,name)||report.assets[name]?.sha256!==ASSETS[name].sha256||report.assets[name]?.bytes!==ASSETS[name].bytes))throw Error('统一中文补充包版本不匹配');
 return local?'local-build':'deployment';
}
