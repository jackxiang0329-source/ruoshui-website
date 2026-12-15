import {measurement} from './measurement-core.mjs';
import {queryCommand,queryReport} from './query-core.mjs';
export const LIMIT=16384, MAX_OUTPUT=32*1024*1024;
export const FORMATS=['glb','stl','step','3mf','obj','svg','png'];
export const VIEWS=['quad','iso','front','back','top','left','right'];
export function validate(code,view,format){
 if(typeof code!=='string'||!code.trim()||new TextEncoder().encode(code).length>LIMIT)throw Error('脚本为空或超过 16 KiB');
 if(!VIEWS.includes(view)||!FORMATS.includes(format))throw Error('不支持的视图或格式');
}
export function build(engine,{code,view='quad',format='png',mode='preview',asset=null,part='',query='',other='',z=0}){
 validate(code,view,format);
 if(!['preview','export','measure','query'].includes(mode))throw Error('不支持的操作');
 if(asset&&(!/^reference\.(glb|obj|stl)$/.test(asset.name)||!(asset.bytes instanceof Uint8Array)||!asset.bytes.length||asset.bytes.length>8*1024*1024))throw Error('参考网格无效');
 const session=engine.createSession();
 try{
  if(asset)session.insertAsset(asset.name,asset.bytes);
  const obs=session.eval(code,{strict:true});
  if(!obs.ok||obs.boolean_approximate||!Object.keys(obs.parts||{}).length)throw Error(obs.text||'严格建模检查未通过');
  const rows=Object.entries(obs.parts);
  if(rows.some(([,v])=>!v.watertight||v.non_manifold_edges!==0||v.nan_verts!==0||!v.consistent_winding||v.degenerate_faces!==0))throw Error('几何检查未通过：模型存在非闭合、退化或非流形网格');
  if(mode==='query'){
   const cmd=queryCommand(query,part,other,z,rows.map(([name])=>name));
   const unit=session.features(part).unit;
   const result=session.eval(cmd,{strict:true});
   if(!result.ok||result.boolean_approximate)throw Error(result.text||'几何查询失败');
   return {queryReport:queryReport(query,part,other,z,result.text,unit)};
  }
  if(mode==='measure'){
   if(typeof part!=='string'||!rows.some(([name])=>name===part))throw Error('请选择已有部件');
   const result=measurement(session.features(part));if(result.part!==part)throw Error('引擎返回的部件不匹配');
   return {measurement:result};
  }
  const bytes=mode==='preview'||format==='png'?session.exportViewPngBytes({scene:true,size:512,view}):session.exportSceneBytes(format);
  if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_OUTPUT)throw Error('导出为空或超过 32 MiB');
  return {bytes,report:rows.map(([name,v])=>({name,vertices:v.verts,triangles:v.tris,watertight:v.watertight,volume:v.volume,size:v.size,bboxMin:v.bbox_min,bboxMax:v.bbox_max})),elapsed:obs.elapsed_ms,warnings:obs.warnings||[]};
 }finally{session.free()}
}
