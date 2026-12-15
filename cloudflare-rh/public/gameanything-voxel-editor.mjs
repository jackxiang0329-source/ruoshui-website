import {validatePlayerModel} from './gameanything-player-model.mjs';
import {validateSceneModels} from './gameanything-scene-models.mjs';
import {validateVoxelMaterials} from './gameanything-materials.mjs';
// Draft editor permits incomplete worlds; validateVoxel remains the play/export gate.
export function voxelDraft(raw){
 if(!raw||raw.version!==1||typeof raw.title!=='string'||raw.title.length>100||!Array.isArray(raw.layers)||raw.layers.length<2||raw.layers.length>4)throw Error('场景草稿需要2—4层及标题');
 const h=raw.layers[0]?.length,w=raw.layers[0]?.[0]?.length;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<3||w>10||h<3||h>10||raw.layers.some(l=>!Array.isArray(l)||l.length!==h||l.some(r=>typeof r!=='string'||r.length!==w||!/^[.#SCGL]+$/.test(r))))throw Error('草稿各层须等宽等高3—10格');
 return {version:1,title:raw.title,layers:raw.layers.map(l=>l.slice()),...(Object.hasOwn(raw,'materials')?{materials:validateVoxelMaterials(raw.materials)}:{}),...(Object.hasOwn(raw,'models')?{models:validateSceneModels(raw.models,raw.layers)}:{}),...(Object.hasOwn(raw,'playerModel')?{playerModel:validatePlayerModel(raw.playerModel)}:{})};
}
export function paintVoxel(raw,x,y,z,symbol){
 const world=voxelDraft(raw),layers=world.layers.map(l=>l.map(r=>[...r]));
 if(![x,y,z].every(Number.isInteger)||!layers[z]?.[y]||x<0||x>=layers[z][y].length||!['.','#','S','C','G','L'].includes(symbol))throw Error('无效绘制操作');
 if(symbol==='S'||symbol==='G')for(const l of layers)for(const r of l)for(let i=0;i<r.length;i++)if(r[i]===symbol)r[i]='.';
 layers[z][y][x]=symbol;
 const next={...world,layers:layers.map(l=>l.map(r=>r.join('')))};if(next.models)validateSceneModels(next.models,next.layers);return next;
}
export function pairVoxelLadder(raw,x,y,z){
 const w=voxelDraft(raw);
 if(!Number.isInteger(z)||z<0||z>=w.layers.length-1||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=w.layers[0][0].length||y>=w.layers[0].length)throw Error('只能在相邻两层同一格放置梯子');
 if([w.layers[z][y][x],w.layers[z+1][y][x]].some(c=>!['.','L'].includes(c)))throw Error('请先将上下层目标格清理为空地；不会覆盖墙、金币、出生点或出口');
 return paintVoxel(paintVoxel(w,x,y,z,'L'),x,y,z+1,'L');
}
export function blankVoxel(width,height,levels,title='新空间场景'){
 if(![width,height,levels].every(Number.isInteger)||width<3||width>10||height<3||height>10||levels<2||levels>4)throw Error('尺寸超限');
 const layers=Array.from({length:levels},()=>Array.from({length:height},()=>'.'.repeat(width)));
 let w=voxelDraft({version:1,title,layers});
 w=paintVoxel(w,0,0,0,'S');w=paintVoxel(w,0,0,levels-1,'G');
 for(let z=0;z<levels-1;z++)w=pairVoxelLadder(w,width-1,height-1,z);
 return w;
}
