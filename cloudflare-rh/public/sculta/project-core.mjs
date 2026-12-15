import {validate} from './model-core.mjs';
export const ASSET_LIMIT=8*1024*1024,PROJECT_LIMIT=12*1024*1024;
export function assetName(filename){
 const ext=/\.(glb|obj|stl)$/i.exec(String(filename))?.[1]?.toLowerCase();
 if(!ext)throw Error('仅支持 GLB、OBJ、STL 网格');return 'reference.'+ext;
}
export function validateAsset(asset){
 if(!asset||asset.name!==assetName(asset.name)||!(asset.bytes instanceof Uint8Array)||!asset.bytes.length||asset.bytes.length>ASSET_LIMIT)throw Error('参考网格无效或超过 8 MiB');
 return asset;
}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)}
export function encodeProject(code,asset=null){
 validate(code,'quad','glb');if(asset)validateAsset(asset);
 const raw=JSON.stringify({schema:'ruoshui-sculta-project-v1',code,asset:asset?{name:asset.name,data:base64(asset.bytes)}:null});
 if(new TextEncoder().encode(raw).length>PROJECT_LIMIT)throw Error('项目超过 12 MiB');return raw;
}
export function decodeProject(raw){
 if(typeof raw!=='string'||raw.length>PROJECT_LIMIT||new TextEncoder().encode(raw).length>PROJECT_LIMIT)throw Error('项目超过 12 MiB');
 const p=JSON.parse(raw);
 if(!p||p.schema!=='ruoshui-sculta-project-v1'||Object.keys(p).length!==3||!Object.hasOwn(p,'asset'))throw Error('项目格式不受支持');
 validate(p.code,'quad','glb');
 let asset=null;
 if(p.asset!==null){
  const a=p.asset;
  if(!a||Object.keys(a).length!==2||typeof a.data!=='string'||a.data.length>Math.ceil(ASSET_LIMIT/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(a.data))throw Error('参考网格编码无效');
  const bytes=Uint8Array.from(atob(a.data),c=>c.charCodeAt(0));asset=validateAsset({name:a.name,bytes});
 }
 return {code:p.code,asset};
}
