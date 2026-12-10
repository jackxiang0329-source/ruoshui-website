import {actorAppearance} from './gameanything-actor.mjs';
import {validateTexture} from './gameanything-texture.mjs';
// Optional, bounded appearance metadata; never accepts URLs, shader source or arbitrary assets.
export function defaultVoxelMaterials(){
 return {floor:'#597a82',wall:'#94abb8',ladder:'#c99959',coin:'#ffc729',goal:'#38c97a',pattern:'solid',scale:4};
}
export function validateVoxelMaterials(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('材质必须为对象');
 const defaults=defaultVoxelMaterials(),keys=Object.keys(raw);
 if(keys.some(k=>!Object.hasOwn(defaults,k)&&!['texture','lighting','sparks','actor'].includes(k)))throw Error('未知材质字段');
 const out={...defaults};
 for(const k of ['floor','wall','ladder','coin','goal'])if(Object.hasOwn(raw,k)){
  if(typeof raw[k]!=='string'||!/^#[0-9a-fA-F]{6}$/.test(raw[k]))throw Error('材质颜色必须为六位十六进制色值');
  out[k]=raw[k].toLowerCase();
 }
 if(Object.hasOwn(raw,'pattern')){if(!['solid','checker','brick','stripes','image'].includes(raw.pattern))throw Error('未知纹理模式');out.pattern=raw.pattern}
 if(Object.hasOwn(raw,'scale')){if(!Number.isInteger(raw.scale)||raw.scale<1||raw.scale>12)throw Error('纹理密度须为1—12的整数');out.scale=raw.scale}
 if(Object.hasOwn(raw,'texture'))out.texture=validateTexture(raw.texture);
 if(Object.hasOwn(raw,'lighting')){if(!['classic','lantern'].includes(raw.lighting))throw Error('未知光照模式');out.lighting=raw.lighting}
 if(Object.hasOwn(raw,'sparks')){if(typeof raw.sparks!=='boolean')throw Error('粒子开关须为布尔值');out.sparks=raw.sparks}
 if(Object.hasOwn(raw,'actor'))out.actor=actorAppearance(raw.actor);
 if(out.pattern==='image'&&!out.texture)throw Error('图片纹理需要本地贴图');
 return out;
}
export function voxelMaterialColors(raw){
 if(raw===undefined)return {floor:[.35,.48,.51],wall:[.58,.67,.72],ladder:[.79,.60,.35],coin:[1,.78,.16],goal:[.22,.79,.48]};
 const m=validateVoxelMaterials(raw),out={};
 for(const k of ['floor','wall','ladder','coin','goal'])out[k]=[1,3,5].map(i=>parseInt(m[k].slice(i,i+2),16)/255);
 return out;
}
export function voxelPatternUniforms(raw){
 const m=raw===undefined?defaultVoxelMaterials():validateVoxelMaterials(raw);
 return {pattern:['solid','checker','brick','stripes','image'].indexOf(m.pattern),scale:m.scale};
}
