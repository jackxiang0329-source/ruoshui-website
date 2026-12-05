(function(root){
 "use strict";
 const need=(ok,msg)=>{if(!ok)throw Error(msg)},finite=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e30;
 function prepare(data){
  need(data&&Array.isArray(data.vertices)&&data.vertices.length>=3&&data.vertices.length<=10000&&data.vertices.every(v=>Array.isArray(v)&&v.length===3&&v.every(finite)), '网格顶点无效或超限');
  const V=data.vertices,T=data.triangles;need(Array.isArray(T)&&T.length>=1&&T.length<=20000&&T.every(t=>Array.isArray(t)&&t.length===3&&t.every(i=>Number.isSafeInteger(i)&&i>=0&&i<V.length)&&new Set(t).size===3),'网格三角面无效或超限');
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const v of V)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],v[i]);hi[i]=Math.max(hi[i],v[i])}
  const span=Math.max(...hi.map((v,i)=>v-lo[i]));need(span>0,'网格范围为零');const center=lo.map((v,i)=>(v+hi[i])/2),stride=Math.max(1,Math.ceil(T.length/2000));
  const vertices=V.map(v=>v.map((x,i)=>(x-center[i])/span)),faces=T.filter((_,i)=>i%stride===0).map(t=>t.slice());return {vertices,faces,totalFaces:T.length};
 }
 function frame(mesh,yaw,pitch,zoom,w,h){
  need([yaw,pitch,zoom,w,h].every(finite)&&zoom>=.25&&zoom<=4&&w>0&&h>0,'视角参数无效');const a=yaw*Math.PI/180,b=pitch*Math.PI/180,c=Math.cos(a),s=Math.sin(a),d=Math.cos(b),e=Math.sin(b),scale=Math.min(w,h)*.7*zoom;
  const P=mesh.vertices.map(([x,y,z])=>{const u=c*x-s*y,v=s*x+c*y;return [w/2+scale*u,h/2-scale*(d*z-e*v),d*v+e*z]});
  return mesh.faces.map(t=>{const q=t.map(i=>P[i]),depth=(q[0][2]+q[1][2]+q[2][2])/3;return {points:q,depth}}).sort((a,b)=>a.depth-b.depth);
 }
 function mount(canvas,controls,data,onStatus=()=>{}){
  const mesh=prepare(data),ctx=canvas.getContext('2d');need(ctx,'Canvas 2D 不可用');let pending=0,closed=false;const listeners=[];
  function listen(el,event,fn){el.addEventListener(event,fn);listeners.push(()=>el.removeEventListener(event,fn))}
  function render(){pending=0;if(closed)return;const rect=canvas.getBoundingClientRect(),ratio=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.min(1600,Math.round(rect.width*ratio))),h=Math.max(1,Math.min(1200,Math.round(rect.height*ratio)));if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;const yaw=Number(controls.yaw.value),pitch=Number(controls.pitch.value),zoom=Number(controls.zoom.value);const rows=frame(mesh,yaw,pitch,zoom,w,h);ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.lineWidth=Math.max(.6,ratio*.5);ctx.strokeStyle='#284c63';ctx.fillStyle='rgba(113,166,194,.8)';for(const r of rows){ctx.beginPath();ctx.moveTo(r.points[0][0],r.points[0][1]);ctx.lineTo(r.points[1][0],r.points[1][1]);ctx.lineTo(r.points[2][0],r.points[2][1]);ctx.closePath();ctx.fill();ctx.stroke()}onStatus('交互预览 '+rows.length+'/'+mesh.totalFaces+' 面；偏航 '+yaw+'°，俯仰 '+pitch+'°，缩放 '+zoom.toFixed(2)+'×');}
  function schedule(){if(!pending&&!closed)pending=requestAnimationFrame(render)}
  for(const key of ['yaw','pitch','zoom'])listen(controls[key],'input',schedule);
  listen(controls.reset,'click',()=>{controls.yaw.value='35';controls.pitch.value='25';controls.zoom.value='1';schedule()});
  let drag=null;listen(canvas,'pointerdown',e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:Number(controls.yaw.value),pitch:Number(controls.pitch.value)};canvas.setPointerCapture(e.pointerId)});
  listen(canvas,'pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const yaw=drag.yaw+(e.clientX-drag.x)*.6;controls.yaw.value=String(((yaw+180)%360+360)%360-180);controls.pitch.value=String(Math.max(-85,Math.min(85,drag.pitch+(e.clientY-drag.y)*.6)));schedule()});
  const end=e=>{if(drag?.id===e.pointerId)drag=null};listen(canvas,'pointerup',end);listen(canvas,'pointercancel',end);listen(canvas,'lostpointercapture',end);
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;observer?.observe(canvas);schedule();return ()=>{closed=true;if(pending)cancelAnimationFrame(pending);observer?.disconnect();for(const remove of listeners)remove()};
 }
 Object.defineProperty(root,'RHMathMeshView',{value:Object.freeze({prepare,frame,mount}),writable:false,configurable:false});
})(globalThis);
