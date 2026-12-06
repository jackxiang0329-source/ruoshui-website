export function buildAdvancedPlot(value){
 const r=value?.result,num=s=>{if(typeof s==='number')return Number.isFinite(s)?s:NaN;if(typeof s!=='string'||!/^[-+]?\d+(?:\/\d+)?$/.test(s))return NaN;const [a,b='1']=s.split('/');return Number(a)/Number(b)};
 const good=n=>Number.isFinite(n)&&Math.abs(n)<=1e100;
 if(r?.kind==='exact-surface-samples'||r?.kind==='exact-vector-field-samples'||r?.kind==='exact-poisson-2d-grid'){
  const x=r.x.map(num),y=r.y.map(num),vector=r.kind==='exact-vector-field-samples';
  if(x.length<3||y.length<3||x.length>25||y.length>25||x.some((v,i)=>!good(v)||i&&v<=x[i-1])||y.some((v,i)=>!good(v)||i&&v<=y[i-1])||r.values.length!==y.length||r.values.some(a=>a.length!==x.length))return null;
  const values=r.values.map(row=>row.map(v=>vector?Array.isArray(v)&&v.length===2?v.map(num):[NaN,NaN]:num(v)));
  if(values.some(row=>row.some(v=>vector?v.some(a=>!good(a)):!good(v))))return null;
  return {type:vector?'vector':'surface',x,y,values,variables:r.variables,discrete:r.kind==='exact-poisson-2d-grid'};
 }
 if(r?.kind==='approximate-adaptive-ode'||r?.kind==='unresolved'&&Array.isArray(r.points)&&Array.isArray(r.variables)){
  if(!Array.isArray(r.points)||r.points.length<2||r.points.length>8193||!Array.isArray(r.variables)||r.variables.length<1||r.variables.length>3||r.points.some(p=>!Array.isArray(p)||p.length!==r.variables.length+1||p.some(v=>!good(v))))return null;
  const stride=Math.max(1,Math.ceil((r.points.length-1)/240)),points=r.points.filter((p,i)=>i%stride===0||i===r.points.length-1);return {type:'ode',points,variables:r.variables,partial:r.kind==='unresolved'};
 }
 return null;
}
export function projectSurface(data,azimuth,elevation){
 if(data?.type!=='surface'||!Number.isFinite(azimuth)||!Number.isFinite(elevation))return null;
 const {x,y,values}=data,z=values.flat(),lo=Math.min(...z),hi=Math.max(...z),span=Math.max(hi-lo,1e-100),a=azimuth*Math.PI/180,e=elevation*Math.PI/180;
 const norm=(v,l,h)=>2*(v-l)/(h-l)-1;
 const p=values.map((row,j)=>row.map((v,i)=>{const u=norm(x[i],x[0],x.at(-1)),w=norm(y[j],y[0],y.at(-1)),q=hi===lo?0:2*(v-lo)/span-1,X=u*Math.cos(a)-w*Math.sin(a),Y=u*Math.sin(a)+w*Math.cos(a);return [X,Y*Math.sin(e)-q*Math.cos(e),Y*Math.cos(e)+q*Math.sin(e)]}));
 if(p.flat(2).some(v=>!Number.isFinite(v)))return null;return p;
}
export function renderAdvancedMathPlot(host,value){
 const data=buildAdvancedPlot(value);if(!data)return false;host.replaceChildren();
 const NS='http://www.w3.org/2000/svg',make=(name,attrs={})=>{const el=document.createElementNS(NS,name);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el},svg=make('svg',{viewBox:'0 0 600 340',role:'img',style:'width:100%;max-width:740px;display:block'});
 const text=(x,y,s,anchor='middle')=>{const el=make('text',{x,y,'font-size':12,fill:'currentColor','text-anchor':anchor});el.textContent=s;svg.append(el)},line=(x1,y1,x2,y2,stroke='currentColor',opacity=.2)=>svg.append(make('line',{x1,y1,x2,y2,stroke,'stroke-opacity':opacity,'stroke-width':1.2}));
 const colors=['#16867a','#b65a27','#6266b3'];let caption='';
 if(data.type==='surface'){
  const controls=document.createElement('div');controls.className='row';const control=(name,min,max,val)=>{const label=document.createElement('label'),input=document.createElement('input');label.textContent=name+' ';input.type='range';input.min=String(min);input.max=String(max);input.value=String(val);input.setAttribute('aria-label',name);label.append(input);controls.append(label);return input};
  const az=control('方位角',0,360,35),el=control('仰角',10,80,35);
  const draw=()=>{svg.replaceChildren();const p=projectSurface(data,Number(az.value),Number(el.value));if(!p)return;const X=v=>300+v*95,Y=v=>170+v*95,cells=[];
   for(let j=0;j<p.length-1;j++)for(let i=0;i<p[j].length-1;i++){const v=[p[j][i],p[j][i+1],p[j+1][i+1],p[j+1][i]],depth=v.reduce((s,p)=>s+p[2],0)/4;cells.push({v,depth})}
   cells.sort((a,b)=>a.depth-b.depth);for(const {v,depth} of cells)svg.append(make('polygon',{points:v.map(p=>`${X(p[0])},${Y(p[1])}`).join(' '),fill:'#16867a','fill-opacity':Math.max(.15,Math.min(.75,.42+depth*.13)),stroke:'#25655c','stroke-width':.7}));
   text(300,328,'旋转投影 · z = f(x,y)');
  };az.addEventListener('input',draw);el.addEventListener('input',draw);host.append(controls);draw();caption=data.discrete?'二维 Poisson 精确离散网格值；旋转面片为近似展示，非连续 PDE 解。':'精确有理网格采样；旋转和网格面片为近似投影，非网格间严格曲面证明。';
 }else if(data.type==='vector'){
  const {x,y,values}=data,X=v=>52+(v-x[0])/(x.at(-1)-x[0])*510,Y=v=>300-(v-y[0])/(y.at(-1)-y[0])*270,m=Math.max(...values.flat().map(v=>Math.hypot(...v))),len=Math.min(510/(x.length-1),270/(y.length-1))*.42;
  if(x[0]<=0&&x.at(-1)>=0)line(X(0),30,X(0),300);if(y[0]<=0&&y.at(-1)>=0)line(52,Y(0),562,Y(0));
  for(let j=0;j<y.length;j++)for(let i=0;i<x.length;i++){const [u,v]=values[j][i],mag=Math.hypot(u,v),px=X(x[i]),py=Y(y[j]);if(!mag){svg.append(make('circle',{cx:px,cy:py,r:2,fill:colors[0]}));continue}const l=len*mag/m,dx=l*u/mag,dy=-l*v/mag,ex=px+dx,ey=py+dy;line(px,py,ex,ey,colors[0],.9);const ang=Math.atan2(dy,dx),s=Math.min(5,l*.4);svg.append(make('path',{d:`M${ex-s*Math.cos(ang-.5)} ${ey-s*Math.sin(ang-.5)} L${ex} ${ey} L${ex-s*Math.cos(ang+.5)} ${ey-s*Math.sin(ang+.5)}`,fill:'none',stroke:colors[0],'stroke-width':1.2}))}
  text(560,323,data.variables?.[0]||'x','end');text(33,25,data.variables?.[1]||'y');caption='箭头方向和相对长度对应网格向量；精确数据保留于结果 JSON。';
 }else{
  const {points,variables}=data,x0=Math.min(points[0][0],points.at(-1)[0]),x1=Math.max(points[0][0],points.at(-1)[0]),ys=points.flatMap(p=>p.slice(1));let y0=Math.min(...ys),y1=Math.max(...ys);if(y0===y1){y0-=1;y1+=1}if(x0===x1)return false;
  const X=x=>52+(x-x0)/(x1-x0)*510,Y=y=>300-(y-y0)/(y1-y0)*270;
  for(let i=0;i<=5;i++){const x=x0+(x1-x0)*i/5,y=y0+(y1-y0)*i/5;line(X(x),30,X(x),300);line(52,Y(y),562,Y(y));text(X(x),320,Number(x.toPrecision(4)));text(46,Y(y)+4,Number(y.toPrecision(4)),'end')}
  variables.forEach((v,j)=>{svg.append(make('polyline',{points:points.map(p=>`${X(p[0])},${Y(p[j+1])}`).join(' '),fill:'none',stroke:colors[j],'stroke-width':2}));const label=make('text',{x:55+j*120,y:18,fill:colors[j],'font-size':12});label.textContent=v;svg.append(label)});caption=(data.partial?'未完整积分的部分轨迹。':'自适应 RK4 数值轨迹。')+'局部误差估计非严格上界，绘图仅为近似。';
 }
 svg.setAttribute('aria-label',caption);const desc=document.createElement('p');desc.className='muted';desc.textContent=caption;host.append(svg,desc);return true;
}
