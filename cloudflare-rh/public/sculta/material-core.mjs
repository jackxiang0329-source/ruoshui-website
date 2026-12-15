// Native Sculta material statement and conservative invariant comparison.
export function materialStatement(part,raw,names){
 if(!Array.isArray(names)||typeof part!=='string'||!/^[A-Za-z][A-Za-z0-9_]{0,127}$/.test(part)||!names.includes(part))throw Error('请选择有效的已验证部件');
 if(!raw||typeof raw.color!=='string'||!/^#[0-9a-f]{6}$/i.test(raw.color))throw Error('颜色无效');
 const fraction=k=>{const v=raw[k];if(!['number','string'].includes(typeof v)||String(v).trim()===''||!Number.isFinite(Number(v))||Number(v)<0||Number(v)>1)throw Error('材质参数须在0至1之间');return Number(v)};
 const rgb=[1,3,5].map(i=>Number((parseInt(raw.color.slice(i,i+2),16)/255).toFixed(8)));
 const metallic=fraction('metallic'),roughness=fraction('roughness');
 return part+' = '+part+' | mat("ruoshui_'+part+'", color=('+rgb.join(', ')+'), metallic='+metallic+', roughness='+roughness+')';
}
export function unchangedGeometry(before,after){
 if(!Array.isArray(before)||!Array.isArray(after)||!before.length||before.length!==after.length)return false;
 const map=new Map(after.map(p=>[p?.name,p]));
 if(map.size!==after.length||new Set(before.map(p=>p?.name)).size!==before.length)return false;
 const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(Math.abs(a),Math.abs(b),1e-12);
 return before.every(a=>{const b=map.get(a?.name);return typeof a?.name==='string'&&!!b&&a.watertight===true&&b.watertight===true&&Number.isSafeInteger(a.vertices)&&a.vertices>0&&Number.isSafeInteger(a.triangles)&&a.triangles>0&&a.vertices===b.vertices&&a.triangles===b.triangles&&near(a.volume,b.volume)&&Array.isArray(a.size)&&a.size.length===3&&Array.isArray(b.size)&&b.size.length===3&&a.size.every((v,i)=>near(v,b.size[i]))});
}
