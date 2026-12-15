// Viewer-only settings; never change source geometry or export materials.
export function clipSettings(axis,percentage,reverse,bounds){
 if(!['x','y','z'].includes(axis)||typeof reverse!=='boolean'||!['string','number'].includes(typeof percentage)||String(percentage).trim()==='')throw Error('剖切参数无效');
 const t=Number(percentage),i=['x','y','z'].indexOf(axis);
 if(!Number.isFinite(t)||t<0||t>100||!Array.isArray(bounds?.min)||!Array.isArray(bounds?.max)||bounds.min.length!==3||bounds.max.length!==3||!bounds.min.every(Number.isFinite)||!bounds.max.every(Number.isFinite)||bounds.min.some((v,j)=>v>bounds.max[j]))throw Error('剖切范围无效');
 const lo=bounds.min[i],hi=bounds.max[i],position=lo+(hi-lo)*t/100;
 const normal=[0,0,0];normal[i]=reverse?-1:1;
 return {normal,constant:-normal[i]*position,position,axis,percentage:t,reverse};
}
export function appearance(raw){
 if(!raw||typeof raw.color!=='string'||!/^#[0-9a-f]{6}$/i.test(raw.color)||typeof raw.wireframe!=='boolean')throw Error('外观参数无效');
 const fraction=k=>{const v=raw[k];if(!['number','string'].includes(typeof v)||String(v).trim()===''||!Number.isFinite(Number(v))||Number(v)<0||Number(v)>1)throw Error('材质参数超出范围');return Number(v)};
 return {color:raw.color.toLowerCase(),roughness:fraction('roughness'),metalness:fraction('metalness'),wireframe:raw.wireframe};
}
