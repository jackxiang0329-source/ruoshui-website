import {validateStaticAsset} from './gameanything-glb.mjs';
import {validateTexture} from './gameanything-texture.mjs';
import {actorAppearance} from './gameanything-actor.mjs';
import {validateVoxelMaterials} from './gameanything-materials.mjs';
export const ASSET_KEY='ruoshui-game-assets-v1',ASSET_MAX=12,ASSET_VERSIONS=3,ASSET_LIMIT=1000000;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const idOk=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v);
const timeOk=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
export function validateAssetData(kind,data){
 switch(kind){
 case 'mesh':return validateStaticAsset(data);
 case 'texture':return validateTexture(data);
 case 'actor':return actorAppearance(data);
 case 'materials':return validateVoxelMaterials(data);
 default:throw Error('未知资产类别');
 }
}
export function validateAsset(raw){
 if(!exact(raw,['id','name','kind','versions'])||!idOk(raw.id)||typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>80||/[\u0000-\u001f\u007f]/.test(raw.name)||!Array.isArray(raw.versions)||raw.versions.length<1||raw.versions.length>ASSET_VERSIONS)throw Error('资产结构无效');
 const versions=raw.versions.map(v=>{if(!exact(v,['at','data'])||!timeOk(v.at))throw Error('资产版本无效');return {at:v.at,data:validateAssetData(raw.kind,v.data)}});
 if(versions.some((v,i)=>i>0&&v.at<versions[i-1].at))throw Error('资产版本时间逆序');
 return {id:raw.id,name:raw.name.trim(),kind:raw.kind,versions};
}
export function parseAssetLibrary(raw,limit=ASSET_LIMIT,max=ASSET_MAX){
 if(raw===null)return [];
 if(typeof raw!=='string'||raw.length>limit)throw Error('资产库存档超限');
 const v=JSON.parse(raw);
 if(!exact(v,['schema','assets'])||v.schema!==1||!Array.isArray(v.assets)||v.assets.length>max)throw Error('资产库结构无效');
 const assets=v.assets.map(validateAsset);
 if(new Set(assets.map(a=>a.id)).size!==assets.length)throw Error('资产编号重复');
 return assets;
}
export function readAssetLibrary(storage){return parseAssetLibrary(storage.getItem(ASSET_KEY))}
export function writeAssetLibrary(storage,assets,expected){
 if(!Array.isArray(assets)||assets.length>ASSET_MAX)throw Error('最多保存12项资产');
 const raw=JSON.stringify({schema:1,assets:assets.map(validateAsset)}),clean=parseAssetLibrary(raw);
 if(storage.getItem(ASSET_KEY)!==expected)throw Error('资产库已变化，请刷新后重试');
 storage.setItem(ASSET_KEY,raw);return clean;
}
export function createAsset(id,name,kind,data,at){return validateAsset({id,name,kind,versions:[{at,data}]})}
export function appendAsset(asset,kind,data,at){
 const a=validateAsset(asset);
 if(a.kind!==kind)throw Error('资产类别不一致');
 if(a.versions.length>=ASSET_VERSIONS)throw Error('版本已满，请导出备份或另存');
 return validateAsset({...a,versions:[...a.versions,{at,data}]});
}
export const ASSET_PACKAGE_LIMIT=4000000;
export function exportAsset(asset){const raw=JSON.stringify({schema:'ruoshui-game-asset/1',asset:validateAsset(asset)});if(raw.length>ASSET_PACKAGE_LIMIT)throw Error('资产导出超限');return raw}
export function importAsset(raw,id){
 if(typeof raw!=='string'||raw.length>ASSET_PACKAGE_LIMIT||!idOk(id))throw Error('资产包容量或编号无效');
 const v=JSON.parse(raw);
 if(!exact(v,['schema','asset'])||v.schema!=='ruoshui-game-asset/1')throw Error('不是弱水资产包');
 return validateAsset({...validateAsset(v.asset),id});
}
export function applySceneAsset(world,kind,data){
 const clean=validateAssetData(kind,data);
 if(kind==='mesh')throw Error('静态模型需要单独指定场景位置和变换');
 const old=world.materials??{};
 return {...world,materials:validateVoxelMaterials(kind==='materials'?clean:kind==='actor'?{...old,actor:clean}:{...old,pattern:'image',texture:clean})};
}
