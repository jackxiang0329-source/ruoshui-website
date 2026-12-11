import {validateGrid,createGridState,moveGrid,sampleGrid} from './gameanything-grid.mjs';
export function createExploreState(map){return {...createGridState(map),facing:0}}
export function stepExplore(map,state,action){
 if(state.won)return state;
 if(action==='turn-left'||action==='turn-right')return {...state,facing:(state.facing+(action==='turn-left'?3:1))%4};
 if(action!=='forward'&&action!=='back')return state;
 const d=['right','down','left','up'][(state.facing+(action==='back'?2:0))%4];
 const next=moveGrid(map,state,d);return next===state?state:{...next,facing:state.facing};
}
// Exact grid DDA; ray direction need not be normalized. Outside the map is solid.
export function castExploreRay(rows,x,y,dx,dy){
 if(![x,y,dx,dy].every(Number.isFinite)||(dx===0&&dy===0))throw Error('射线无效');
 let ix=Math.floor(x),iy=Math.floor(y);
 const w=rows[0].length,h=rows.length,solid=(a,b)=>a<0||a>=w||b<0||b>=h||rows[b][a]==='#';
 if(solid(ix,iy))return {distance:0,side:0};
 const sx=dx<0?-1:1,sy=dy<0?-1:1,tx=dx===0?Infinity:Math.abs(1/dx),ty=dy===0?Infinity:Math.abs(1/dy);
 let ax=dx===0?Infinity:(dx<0?x-ix:ix+1-x)*tx,ay=dy===0?Infinity:(dy<0?y-iy:iy+1-y)*ty;
 for(let i=0;i<w+h+2;i++){
  let distance,side;
  if(ax<ay){distance=ax;ax+=tx;ix+=sx;side=0}
  else if(ay<ax){distance=ay;ay+=ty;iy+=sy;side=1}
  else {distance=ax;if(solid(ix+sx,iy)||solid(ix,iy+sy))return {distance,side:0};ix+=sx;iy+=sy;ax+=tx;ay+=ty;side=0}
  if(solid(ix,iy))return {distance,side};
 }
 throw Error('射线超出地图边界');
}
export function drawExplore(ctx,map,state,width,height){
 const w=map.rows[0].length,flat=map.rows.join(''),x=state.pos%w+.5,y=Math.floor(state.pos/w)+.5;
 const dirs=[[1,0],[0,1],[-1,0],[0,-1]], [dx,dy]=dirs[state.facing],px=-dy*.66,py=dx*.66;
 ctx.fillStyle='#273d52';ctx.fillRect(0,0,width,height/2);ctx.fillStyle='#746c60';ctx.fillRect(0,height/2,width,height/2);
 const depth=new Float64Array(width);
 for(let i=0;i<width;i++){const camera=2*(i+.5)/width-1,hit=castExploreRay(map.rows,x,y,dx+px*camera,dy+py*camera);depth[i]=hit.distance;const span=Math.min(height*4,height/Math.max(.04,hit.distance)),shade=Math.max(35,Math.round(205/(1+hit.distance*.24))-(hit.side?20:0));ctx.fillStyle='rgb('+shade+','+Math.round(shade*.95)+','+Math.round(shade*.85)+')';ctx.fillRect(i,(height-span)/2,1,span)}
 const sprites=[];for(let i=0;i<flat.length;i++){if(flat[i]!=='G'&&(flat[i]!=='C'||state.coins.includes(i)))continue;const vx=i%w+.5-x,vy=Math.floor(i/w)+.5-y,z=vx*dx+vy*dy;if(z<=.15)continue;const lateral=vx*(-dy)+vy*dx;sprites.push({z,screen:width*(.5+lateral/(1.32*z)),color:flat[i]==='G'?'#59d49a':'#ffd05a'})}
 sprites.sort((a,b)=>b.z-a.z);
 for(const s of sprites){const size=Math.min(height,height*.32/s.z),left=Math.max(0,Math.floor(s.screen-size/2)),right=Math.min(width-1,Math.ceil(s.screen+size/2));ctx.fillStyle=s.color;for(let i=left;i<=right;i++)if(s.z<depth[i]){const f=(i-s.screen)/(size/2),h=size*Math.sqrt(Math.max(0,1-f*f));ctx.fillRect(i,(height-h)/2,1,h)}}
}
export function mountExplore(root,map){
 const doc=root.ownerDocument,add=(tag,text,parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.append(e);return e};
 root.replaceChildren();let state=createExploreState(map);
 add('h3',map.title);const status=add('p','');status.setAttribute('role','status');
 const canvas=add('canvas','浏览器不支持画布');canvas.width=320;canvas.height=200;canvas.style.cssText='display:block;width:100%;max-width:640px;aspect-ratio:8/5;background:#273d52';canvas.tabIndex=0;canvas.setAttribute('aria-label','第一人称迷宫；上前进、下后退、左右转向');
 const ctx=canvas.getContext('2d');const mapView=add('pre','');mapView.style.cssText='font:16px/1.4 monospace;white-space:pre-wrap';
 const controls=add('div','');controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:12px 0';
 const buttons=[];for(const [a,label] of [['forward','↑ 前进'],['turn-left','← 左转'],['turn-right','右转 →'],['back','↓ 后退']]){const b=add('button',label,controls);b.type='button';b.style.minHeight='44px';b.onclick=()=>step(a);buttons.push(b)}
 const reset=add('button','重新开始');reset.type='button';reset.onclick=()=>{state=createExploreState(map);render();canvas.focus()};
 function render(){if(ctx)drawExplore(ctx,map,state,canvas.width,canvas.height);const w=map.rows[0].length;mapView.textContent=map.rows.map((row,y)=>[...row].map((c,x)=>{const i=y*w+x;return i===state.pos?['>','v','<','^'][state.facing]:c==='C'&&state.coins.includes(i)?'.':c}).join(' ')).join('\n');status.textContent=(state.won?'通关！':'收集金币并到达出口')+' · '+['东','南','西','北'][state.facing]+' · 金币 '+state.coins.length+'/'+[...map.rows.join('')].filter(c=>c==='C').length+' · 移动 '+state.moves+' 步'+(ctx?'':' · 画布不可用，使用文字地图');buttons.forEach(b=>b.disabled=state.won)}
 function step(action){state=stepExplore(map,state,action);render()}
 canvas.onkeydown=e=>{const a={ArrowUp:'forward',ArrowDown:'back',ArrowLeft:'turn-left',ArrowRight:'turn-right'}[e.key];if(a){e.preventDefault();step(a)}};render();
}
export function standaloneExplore(raw){
 const map=validateGrid(raw),data=JSON.stringify(map).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>弱水百宝箱 · 第一人称迷宫</title><style>body{font:18px/1.6 system-ui;max-width:700px;margin:auto;padding:16px}button{font:inherit;padding:10px}</style><main id="game"></main><script>'+[createGridState,moveGrid,createExploreState,stepExplore,castExploreRay,drawExplore,mountExplore].map(f=>f.toString()).join('\n')+'\nmountExplore(document.getElementById("game"),'+data+');</script></html>';
}
export {sampleGrid};
