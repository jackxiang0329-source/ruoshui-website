// Structured upstream features; no inference from preview pixels.
export function measurement(raw){
 const x=raw?.features,unit=raw?.unit;
 const finite=v=>typeof v==='number'&&Number.isFinite(v);
 const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
 const nonnegative=v=>finite(v)&&v>=0;
 if(!['m','cm','mm','um','in','ft'].includes(unit)||typeof raw.part!=='string'||!x||!vec(x.size)||!x.size.every(nonnegative)||!vec(x.bbox_min)||!vec(x.bbox_max)||!vec(x.center)||!nonnegative(x.surface_area)||x.bbox_min.some((v,i)=>v>x.bbox_max[i])||!Array.isArray(x.planes)||!Array.isArray(x.cylinders))throw Error('引擎测量结果无效');
 const planes=x.planes.slice(0,128).map(p=>{
  if(!p||!vec(p.normal)||!vec(p.centroid)||!nonnegative(p.area)||!finite(p.offset))throw Error('平面特征无效');
  return {orientation:String(p.orientation),normal:p.normal,centroid:p.centroid,area:p.area,offset:p.offset};
 });
 const cylinders=x.cylinders.slice(0,128).map(c=>{
  if(!c||!['bore','boss'].includes(c.kind)||!vec(c.axis)||!vec(c.center)||!nonnegative(c.radius)||!nonnegative(c.diameter)||!nonnegative(c.height))throw Error('圆柱特征无效');
  return {kind:c.kind,axis:c.axis,center:c.center,radius:c.radius,diameter:c.diameter,height:c.height};
 });
 const t=x.wall_thickness;
 const wall=t&&nonnegative(t.min)&&nonnegative(t.median)&&Number.isSafeInteger(t.samples)&&t.samples>0?{min:t.min,median:t.median,samples:t.samples}:null;
 return {part:raw.part,unit,size:x.size,bboxMin:x.bbox_min,bboxMax:x.bbox_max,center:x.center,surfaceArea:x.surface_area,symmetry:Array.isArray(x.symmetry)&&x.symmetry.length===3&&x.symmetry.every(v=>typeof v==='boolean')?x.symmetry:null,wallThicknessEstimate:wall,planes,cylinders,planeCount:x.planes.length,cylinderCount:x.cylinders.length,notes:'离散网格特征；孔径、壁厚及对称性为引擎估计，不能代替制造计量。特征列表各最多128项。'};
}
export function compareDimensions(size,expected,tolerance){
 if(!Array.isArray(size)||size.length!==3||!size.every(v=>Number.isFinite(v)&&v>=0)||!Array.isArray(expected)||expected.length!==3)throw Error('尺寸数据无效');
 const parse=(v)=>{if(!['string','number'].includes(typeof v)||String(v).trim()===''||!Number.isFinite(Number(v))||Number(v)<0)throw Error('请输入非负有限尺寸或公差');return Number(v)};
 const tol=parse(tolerance);
 const axes=['X','Y','Z'].flatMap((axis,i)=>{
  if(typeof expected[i]==='string'&&expected[i].trim()==='')return [];
  const nominal=parse(expected[i]),actual=size[i],deviation=actual-nominal;
  // A scale-based error allowance must never swamp the requested tolerance.
  // Preserve ordinary decimal boundary rounding, but limit the allowance to
  // one billionth of a positive tolerance. Zero tolerance remains exact.
  const roundoff=Math.min(Number.EPSILON*8*Math.max(Math.abs(actual),Math.abs(nominal),tol),tol*1e-9);
  return [{axis,nominal,actual,deviation,tolerance:tol,pass:tol===0?actual===nominal:Math.abs(deviation)<=tol+roundoff}];
 });
 return {axes,pass:axes.length?axes.every(a=>a.pass):null};
}
