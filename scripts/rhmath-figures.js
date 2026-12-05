'use strict';
function createResearchFigures(){
 const need=(v,m)=>{if(!v)throw Error(m)},finite=v=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e30,plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v),esc=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[c]),num=v=>Number(v.toPrecision(5)).toString(),coord=v=>Number(v.toFixed(3)),palette=["#245c89","#b44b35","#187b61","#79529b","#aa771d","#45576b"];
 function pick(o,path){need(Array.isArray(path)&&path.length>=1&&path.length<=12,"路径须为1–12项 JSON 数组");for(const p of path){if(Number.isSafeInteger(p)&&p>=0&&Array.isArray(o)&&p<o.length)o=o[p];else if(typeof p==="string"&&p.length>0&&p.length<=100&&!["__proto__","prototype","constructor"].includes(p)&&plain(o)&&Object.hasOwn(o,p))o=o[p];else throw Error("数值路径不存在")}return o}
 function vector(v){need(Array.isArray(v)&&v.length>=1&&v.length<=4096&&v.every(finite),"需要1–4096个有限数值");return v}
 function matrix(v){need(Array.isArray(v)&&v.length>=1&&v.length<=256&&Array.isArray(v[0])&&v[0].length>=1&&v[0].length<=256&&v.length*v[0].length<=16384&&v.every(r=>Array.isArray(r)&&r.length===v[0].length&&r.every(finite)),"矩阵必须规则、有限且不超过16384元素");return v}
 function bounds(v){let lo=Math.min(...v),hi=Math.max(...v);if(lo===hi){const d=Math.max(Math.abs(lo)*.05,1e-12);lo-=d;hi+=d}return [lo,hi]}
 function mesh(data,title){
  need(plain(data)&&Array.isArray(data.vertices)&&data.vertices.length>=3&&data.vertices.length<=10000&&data.vertices.every(v=>Array.isArray(v)&&v.length===3&&v.every(finite)),"三维顶点超限或无效");
  const V=data.vertices,T=data.triangles;need(Array.isArray(T)&&T.length>=1&&T.length<=20000&&T.every(t=>Array.isArray(t)&&t.length===3&&t.every(i=>Number.isSafeInteger(i)&&i>=0&&i<V.length)&&new Set(t).size===3),"三角面索引超限或无效");
  need(typeof title==="string"&&title.length<=120,"图题超长");const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const v of V)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],v[i]);hi[i]=Math.max(hi[i],v[i])}const span=Math.max(...hi.map((x,i)=>x-lo[i]));need(span>0,"网格范围为零");
  const center=lo.map((v,i)=>(v+hi[i])/2),projected=V.map(v=>{const [x,y,z]=v.map((a,i)=>(a-center[i])/span);return [(x-y)/Math.sqrt(2),(x+y-2*z)/Math.sqrt(6),(x+y+z)/Math.sqrt(3)]});
  const bx=bounds(projected.map(v=>v[0])),by=bounds(projected.map(v=>v[1])),scale=Math.min(680/(bx[1]-bx[0]),350/(by[1]-by[0])),sx=v=>390+(v-(bx[0]+bx[1])/2)*scale,sy=v=>245+(v-(by[0]+by[1])/2)*scale;
  const stride=Math.max(1,Math.ceil(T.length/1500)),faces=[];for(let i=0;i<T.length;i+=stride){const p=T[i].map(j=>projected[j]);faces.push({p,depth:p.reduce((s,v)=>s+v[2],0)/3})}faces.sort((a,b)=>a.depth-b.depth);
  const shapes=faces.map(({p})=>'<polygon points="'+p.map(v=>coord(sx(v[0]))+','+coord(sy(v[1]))).join(' ')+'" fill="#91b6ce" fill-opacity=".76" stroke="#245c89" stroke-width=".65"/>').join("");
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 780 470" width="780" height="470" role="img" aria-label="'+esc(title||"三维网格正交投影")+'"><rect width="780" height="470" fill="white"/><g font-family="sans-serif"><text x="390" y="30" text-anchor="middle" font-size="18" fill="#263744">'+esc(title||"三维网格正交投影")+'</text>'+shapes+'<text x="390" y="455" text-anchor="middle" font-size="12" fill="#263744">正交投影 · '+faces.length+'/'+T.length+' 三角面 · 非交互预览</text></g></svg>';
  const obj=["# RHMath scientific mesh; original xyz coordinate units",...V.map(v=>"v "+v.join(" ")),...T.map(t=>"f "+t.map(i=>i+1).join(" "))].join("\n")+"\n";
  return {svg,obj,csv:"x,y,z\n"+V.map(v=>v.join(",")).join("\n")+"\n",summary:{vertices:V.length,triangles:T.length,previewTriangles:faces.length},scope:"固定视角、最多1500个抽样三角面预览；完整OBJ保留所有顶点及面，不保证隐藏面、拓扑或物理单位。CSV仅导出顶点。"};
 }
 function build({kind,data,x=null,title="",xLabel="",yLabel=""}){
  if(kind==="mesh")return mesh(data,title);
  need(["line","scatter","histogram","heatmap"].includes(kind),"未登记图表类型");for(const s of [title,xLabel,yLabel])need(typeof s==="string"&&s.length<=120,"图题或轴标题超长");
  const W=780,H=470,L=88,R=kind==="heatmap"?102:30,T=58,B=76,pw=W-L-R,ph=H-T-B;let parts=[],summary={},csv="",axisX=xLabel||"x",axisY=yLabel||"y";
  const line=(x1,y1,x2,y2,c="#cdd4da",width=1)=>`<line x1="${coord(x1)}" y1="${coord(y1)}" x2="${coord(x2)}" y2="${coord(y2)}" stroke="${c}" stroke-width="${width}"/>`;
  const text=(x,y,s,align="middle",size=13)=>`<text x="${coord(x)}" y="${coord(y)}" text-anchor="${align}" font-size="${size}" fill="#263744">${esc(s)}</text>`;
  const rect=(x,y,w,h,fill)=>`<rect x="${coord(x)}" y="${coord(y)}" width="${coord(w)}" height="${coord(h)}" fill="${fill}"/>`;
  function axes(xr,yr){const sx=v=>L+(v-xr[0])/(xr[1]-xr[0])*pw,sy=v=>T+ph-(v-yr[0])/(yr[1]-yr[0])*ph;for(let i=0;i<=5;i++){const a=xr[0]+(xr[1]-xr[0])*i/5,b=yr[0]+(yr[1]-yr[0])*i/5;parts.push(line(sx(a),T,sx(a),T+ph),line(L,sy(b),L+pw,sy(b)),text(sx(a),T+ph+20,num(a)),text(L-9,sy(b)+4,num(b),"end"))}parts.push(line(L,T+ph,L+pw,T+ph,"#263744",1.4),line(L,T,L,T+ph,"#263744",1.4),text(L+pw/2,H-19,axisX),`<g transform="translate(20 ${T+ph/2}) rotate(-90)">${text(0,0,axisY)}</g>`);return {sx,sy}}
  if(kind==="heatmap"){
   const a=matrix(data),h=a.length,w=a[0].length,flat=a.flat(),[lo,hi]=bounds(flat);const color=v=>{const t=(v-lo)/(hi-lo),c=[Math.round(241-208*t),Math.round(247-158*t),Math.round(251-91*t)];return `rgb(${c.join(",")})`};for(let i=0;i<h;i++)for(let j=0;j<w;j++)parts.push(rect(L+j*pw/w,T+i*ph/h,pw/w+.15,ph/h+.15,color(a[i][j])));for(let i=0;i<50;i++)parts.push(rect(L+pw+18,T+(49-i)*ph/50,14,ph/50+.2,color(lo+(hi-lo)*i/49)));parts.push(text(L+pw+38,T+5,num(hi),"start"),text(L+pw+38,T+ph,num(lo),"start"),text(L+pw/2,H-19,xLabel||"列索引（0起始）"),text(L,T+ph+20,"0"),text(L+pw,T+ph+20,String(w-1)),text(L-9,T+5,"0","end"),text(L-9,T+ph,String(h-1),"end"),`<g transform="translate(20 ${T+ph/2}) rotate(-90)">${text(0,0,yLabel||"行索引（0起始）")}</g>`);summary={shape:[h,w],min:Math.min(...flat),max:Math.max(...flat)};csv=a.map(r=>r.join(",")).join("\n")+"\n"
  }else if(kind==="histogram"){
   const a=vector(data),[lo,hi]=bounds(a),n=Math.max(1,Math.min(40,Math.ceil(Math.sqrt(a.length)))),step=(hi-lo)/n,counts=Array(n).fill(0);for(const v of a)counts[Math.max(0,Math.min(n-1,Math.floor((v-lo)/step)))]++;axisY=yLabel||"计数";const {sx,sy}=axes([lo,hi],[0,Math.max(...counts,1)]);for(let i=0;i<n;i++)parts.push(rect(sx(lo+i*step)+.5,sy(counts[i]),Math.max(0,pw/n-1),T+ph-sy(counts[i]),palette[0]));summary={n:a.length,bins:n,min:Math.min(...a),max:Math.max(...a)};csv=["lower,upper,count",...counts.map((c,i)=>[lo+i*step,lo+(i+1)*step,c].join(","))].join("\n")+"\n"
  }else{
   const series=Array.isArray(data[0])?matrix(data):vector(data).map(v=>[v]);const n=series.length,k=series[0].length;need(n<=4096&&k<=6,"曲线最多6列与4096点（矩阵最多256行）");const xx=x===null?Array.from({length:n},(_,i)=>i):vector(x);need(xx.length===n,"横坐标与纵坐标长度不一致");if(kind==="line")need(xx.every((v,i)=>i===0||v>=xx[i-1]),"折线图横坐标须非递减；可使用散点图");const {sx,sy}=axes(bounds(xx),bounds(series.flat()));for(let j=0;j<k;j++){if(kind==="line")parts.push(`<polyline fill="none" stroke="${palette[j]}" stroke-width="1.8" points="${series.map((r,i)=>`${coord(sx(xx[i]))},${coord(sy(r[j]))}`).join(" ")}"/>`);if(kind==="scatter"||n===1)for(let i=0;i<n;i++)parts.push(`<circle cx="${coord(sx(xx[i]))}" cy="${coord(sy(series[i][j]))}" r="2.3" fill="${palette[j]}"/>`);if(k>1){parts.push(line(L+j*106,42,L+j*106+16,42,palette[j],2),text(L+j*106+21,46,"系列 "+(j+1),"start",11))}}summary={points:n,series:k,xRange:[Math.min(...xx),Math.max(...xx)]};csv=[["x",...Array.from({length:k},(_,i)=>"y"+(i+1))].join(","),...series.map((r,i)=>[xx[i],...r].join(","))].join("\n")+"\n"
  }
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title||kind)}"><rect width="${W}" height="${H}" fill="white"/><g font-family="sans-serif">${text(W/2,27,title||kind,"middle",18)}${parts.join("")}</g></svg>`;
  return {svg,csv,summary,scope:"图表显示给定数值；不自动推断误差条、单位、显著性或物理坐标。"};
 }
 return Object.freeze({pick,build})
}
Object.defineProperty(globalThis,'RHMathFigures',{value:createResearchFigures(),writable:false,configurable:false});
