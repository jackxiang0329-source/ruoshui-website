'use strict';
// Shared, bounded scientific-result discovery. Suggestions do not infer physical units.
function createResultExplorer(){
 const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 const finite=v=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e30;
 const safe=k=>typeof k==="string"&&k.length>0&&k.length<=100&&!["__proto__","constructor","prototype"].includes(k);
 const vector=v=>Array.isArray(v)&&v.length>=1&&v.length<=4096&&v.every(finite);
 const matrix=v=>Array.isArray(v)&&v.length>=1&&v.length<=256&&Array.isArray(v[0])&&v[0].length>=1&&v[0].length<=256&&v.length*v[0].length<=16384&&v.every(r=>Array.isArray(r)&&r.length===v[0].length&&r.every(finite));
 const coordinates=["times","time","frequencies","frequency","wavelengths","wavelengthMeters","angles","positions","periods","grid","x"];
 function discover(root){
  const options=[],scalars=[];let visits=0,truncated=false;
  const label=p=>p.map(k=>typeof k==="number"?"["+k+"]":k).join(" / ").slice(0,120);
  const add=(kind,data,path,x=null,xLabel="")=>{
   if(options.length>=24){truncated=true;return}
   options.push({kind,data,x,title:label(path),xLabel,yLabel:label(path),label:label(path)+" · "+({line:"折线",scatter:"散点",histogram:"直方",heatmap:"热图",mesh:"三维网格"}[kind])+(x?"（横轴 "+xLabel+"）":"")});
  };
  function visit(v,path,parent,depth){
   if(++visits>512||depth>6||options.length>=24){truncated=true;return}
   if(finite(v)){if(scalars.length<48)scalars.push({label:label(path),value:v});else truncated=true;return}
   if(plain(v)){
    if(Array.isArray(v.vertices)&&v.vertices.length>=3&&v.vertices.length<=10000&&Array.isArray(v.triangles)&&v.triangles.length>=1&&v.triangles.length<=20000){add("mesh",v,[...path,"网格"]);return}
    for(const k of Object.keys(v).slice(0,80)){if(visits>=512||options.length>=24){truncated=true;break}if(safe(k))visit(v[k],[...path,k],v,depth+1)}
    if(Object.keys(v).length>80)truncated=true;
    return;
   }
   if(!Array.isArray(v)||!v.length)return;
   if(vector(v)){
    let x=null,xLabel="";
    if(plain(parent))for(const k of coordinates){if(k!==path.at(-1)&&vector(parent[k])&&parent[k].length===v.length&&parent[k].every((a,i)=>!i||a>=parent[k][i-1])){x=parent[k];xLabel=k;break}}
    add("line",v,path,x,xLabel);
    if(v.length>=3)add("histogram",v,path);
    return;
   }
   if(matrix(v)){
    add("heatmap",v,path);
    if(v[0].length<=6&&v.length>1)add("line",v,path);
    return;
   }
   // Record tables: only complete finite numeric columns, no implicit missing-value deletion.
   if(v.length<=4096&&plain(v[0])&&v.every(plain)){
    const names=Object.keys(v[0]).filter(safe).slice(0,16);
    const columns=new Map();
    for(const k of names)if(v.every(r=>Object.hasOwn(r,k)&&finite(r[k])))columns.set(k,v.map(r=>r[k]));
    for(const [k,values] of columns){
     if(options.length>=24){truncated=true;break}
     let x=null,xLabel="";
     for(const name of coordinates){const c=columns.get(name);if(name!==k&&c&&c.every((a,i)=>!i||a>=c[i-1])){x=c;xLabel=name;break}}
     add("line",values,[...path,k],x,xLabel);
    }
    if(columns.size)return;
   }
   // Explicitly label bounded higher-rank slices; never flatten the entire tensor.
   for(let i=0;i<Math.min(v.length,4);i++){
    if(Array.isArray(v[i])||plain(v[i]))visit(v[i],[...path,i],null,depth+1);
    if(visits>=512||options.length>=24)break;
   }
   if(v.length>4)truncated=true;
  }
  if(plain(root))visit(root,[],null,0);
  return {options,scalars,truncated};
 }
 function mount(host,result,figures){
  const found=discover(result),doc=host.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n};
  const panel=el("section"),note=el("p","自动发现有限数值字段；横轴配对仅为建议，必须核验单位、采样与科学含义。"),select=el("select"),draw=el("button","生成图表"),svg=el("button","导出 SVG"),csv=el("button","导出 CSV"),obj=el("button","导出 OBJ"),status=el("p"),image=el("img");
  select.setAttribute("aria-label","自动发现的科研图表");status.setAttribute("aria-live","polite");image.alt="科研结果图表";image.style.maxWidth="100%";image.hidden=true;
  let figure=null,url=null,disposed=false;
  const release=()=>{if(url){URL.revokeObjectURL(url);url=null}image.removeAttribute("src");image.hidden=true;figure=null;svg.disabled=csv.disabled=obj.disabled=true};
  const save=(data,name,type)=>{const link=el("a");const href=URL.createObjectURL(new Blob([data],{type}));link.href=href;link.download=name;doc.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)};
  if(found.scalars.length){
   const details=el("details"),summary=el("summary","数值指标（最多48项）"),dl=el("dl");for(const row of found.scalars)dl.append(el("dt",row.label),el("dd",String(row.value)));details.append(summary,dl);panel.append(details);
  }
  for(const [i,p] of found.options.entries()){const o=el("option",p.label);o.value=String(i);select.append(o)}
  const buttons=el("div");for(const b of [draw,svg,csv,obj])b.type="button";buttons.append(draw,svg,csv,obj);
  panel.append(note,select,buttons,status,image);host.append(panel);release();
  draw.disabled=select.disabled=!found.options.length;
  status.textContent=found.options.length?"发现 "+found.options.length+" 个图表候选"+(found.truncated?"（有界扫描，可能还有其他字段）":""):"没有可直接绘制的有界数值字段；仍可检查完整结果 JSON";
  select.onchange=()=>{release();status.textContent="已选择候选，点击生成图表"};
  draw.onclick=()=>{if(disposed)return;release();try{const p=found.options[Number(select.value)];if(!p)throw Error("请选择候选");figure=figures.build(p);url=URL.createObjectURL(new Blob([figure.svg],{type:"image/svg+xml"}));image.src=url;image.hidden=false;svg.disabled=false;csv.disabled=!figure.csv;obj.disabled=!figure.obj;status.textContent=JSON.stringify(figure.summary)+"。"+figure.scope}catch(e){release();status.textContent=e.message}};
  svg.onclick=()=>{if(figure)save(figure.svg,"rhmath-result.svg","image/svg+xml")};
  csv.onclick=()=>{if(figure?.csv)save(figure.csv,"rhmath-result.csv","text/csv;charset=utf-8")};
  obj.onclick=()=>{if(figure?.obj)save(figure.obj,"rhmath-result.obj","text/plain;charset=utf-8")};
  return ()=>{if(disposed)return;disposed=true;release();panel.remove()};
 }
 return Object.freeze({discover,mount});
}
Object.defineProperty(globalThis,'RHMathResultExplorer',{value:createResultExplorer(),writable:false,configurable:false});
