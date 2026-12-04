// Fixed, independently testable visual diagnostics for rasterized Office pages.
// Only measures page ink, blank pages and clipped-edge risk. Not semantic OCR.
export function inspectOfficeRaster({width,height,rgba}){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<64||height<64||width*height>16000000||!(rgba instanceof Uint8Array||rgba instanceof Uint8ClampedArray)||rgba.length!==width*height*4)throw Error('无效的页面像素。');
 let ink=0,edge=0;const margin=Math.max(2,Math.round(Math.min(width,height)*.006));let left=width,top=height,right=-1,bottom=-1;
 // Ignore near-white antialiasing and transparent pixels. Solid colored slides are not supported here.
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;if(rgba[i+3]<128||Math.min(rgba[i],rgba[i+1],rgba[i+2])>=235)continue;
  ink++;if(x<margin||y<margin||x>=width-margin||y>=height-margin)edge++;
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 const coverage=ink/(width*height),edgeRatio=edge/Math.max(1,ink);
 return {width,height,coverage,edgeRatio,blank:coverage<.0002,edgeRisk:edge>=12&&edgeRatio>.025,backgroundRisk:coverage>.80,bounds:ink?{left,top,right,bottom}:null};
}
export function compareOfficeVisualTrial(before,after){
 // A candidate can only be offered, never applied automatically. Text equality is necessary,
 // but is not sufficient to prove preservation of equations, images, charts or semantics.
 if(!before||!after||before.complete!==true||after.complete!==true||!Array.isArray(before.pages)||!Array.isArray(after.pages)||!before.pages.length||before.pages.length>60||before.pages.length!==after.pages.length||!(/^[a-f0-9]{64}$/.test(before.textSha256||''))||before.textSha256!==after.textSha256)return {accepted:false,reason:'incomplete-or-content-changed'};
 const valid=p=>p&&typeof p.blank==='boolean'&&typeof p.edgeRisk==='boolean'&&p.backgroundRisk===false&&Number.isFinite(p.coverage)&&p.coverage>=0&&p.coverage<=1&&Number.isFinite(p.edgeRatio)&&p.edgeRatio>=0&&p.edgeRatio<=1;
 if(!before.pages.every(valid)||!after.pages.every(valid))return {accepted:false,reason:'unsupported-raster'};
 // An absolute threshold alone permits severe loss on sparse pages. Require relative
 // coverage stability for nonblank pages; this is a conservative heuristic, not semantic proof.
 if(after.pages.some((p,i)=>p.width!==before.pages[i].width||p.height!==before.pages[i].height||p.blank!==before.pages[i].blank||p.edgeRatio>before.pages[i].edgeRatio+.001||Math.abs(p.coverage-before.pages[i].coverage)>.035||(!before.pages[i].blank&&Math.abs(p.coverage-before.pages[i].coverage)>before.pages[i].coverage*.25)||p.edgeRisk&&!before.pages[i].edgeRisk))return {accepted:false,reason:'new-risk'};
 return before.pages.some((p,i)=>p.edgeRisk&&!after.pages[i].edgeRisk)?{accepted:true,reason:'edge-risk-reduced',requiresReview:true}:{accepted:false,reason:'no-observed-improvement'};
}
