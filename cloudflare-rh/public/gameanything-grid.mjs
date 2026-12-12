export function validateGrid(raw){
 if(!raw||raw.version!==1||typeof raw.title!=='string'||!raw.title.trim()||raw.title.length>100||!Array.isArray(raw.rows)||raw.rows.length<3||raw.rows.length>16)throw Error('需要版本 1、标题及 3—16 行地图');
 const w=raw.rows[0]?.length;if(!Number.isInteger(w)||w<3||w>16||raw.rows.some(r=>typeof r!=='string'||r.length!==w||!/^[.#SCG]+$/.test(r)))throw Error('地图需等宽 3—16 列，仅允许 . # S C G');
 const rows=raw.rows.slice(),flat=rows.join(''),start=flat.indexOf('S'),goal=flat.indexOf('G');
 if(start<0||goal<0||flat.lastIndexOf('S')!==start||flat.lastIndexOf('G')!==goal)throw Error('需要唯一出生点和出口');
 const seen=new Set([start]),queue=[start];for(let i=0;i<queue.length;i++){const p=queue[i],x=p%w,y=Math.floor(p/w);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,n=ny*w+nx;if(nx>=0&&nx<w&&ny>=0&&ny<rows.length&&flat[n]!=='#'&&!seen.has(n)){seen.add(n);queue.push(n)}}}
 if(!seen.has(goal)||[...flat].some((c,i)=>c==='C'&&!seen.has(i)))throw Error('出口或金币不可达');
 return {version:1,title:raw.title.trim(),rows};
}

export function createGridState(map){return {pos:map.rows.join('').indexOf('S'),coins:[],moves:0,won:false}}

export function moveGrid(map,state,direction){
 if(state.won||!Object.hasOwn({up:1,down:1,left:1,right:1},direction))return state;
 const w=map.rows[0].length,flat=map.rows.join(''),x=state.pos%w,y=Math.floor(state.pos/w);
 const [dx,dy]={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[direction],nx=x+dx,ny=y+dy,n=ny*w+nx;
 if(nx<0||nx>=w||ny<0||ny>=map.rows.length||flat[n]==='#')return state;
 const coins=flat[n]==='C'&&!state.coins.includes(n)?[...state.coins,n]:state.coins;
 return {pos:n,coins,moves:state.moves+1,won:flat[n]==='G'&&coins.length===[...flat].filter(c=>c==='C').length};
}

export function mountGrid(root,map){
 const doc=root.ownerDocument,w=map.rows[0].length,flat=map.rows.join(''),total=[...flat].filter(c=>c==='C').length;
 let state=createGridState(map);
 root.replaceChildren();const add=(tag,text,parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.append(e);return e};
 add('h3',map.title);const status=add('p','');status.setAttribute('role','status');
 const board=add('div','');board.tabIndex=0;board.setAttribute('aria-label','游戏地图，使用方向键移动');board.style.cssText='display:grid;grid-template-columns:repeat('+w+',minmax(0,1fr));max-width:540px;gap:2px;touch-action:manipulation';
 const cells=[...flat].map(()=>{const el=add('span','',board);el.style.cssText='aspect-ratio:1;display:grid;place-items:center;font-size:clamp(10px,2.5vw,22px);border:1px solid #9ca3af;min-width:0';return el});
 const controls=add('div','');controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:12px 0';
 const buttons=[];for(const [d,t] of [['up','↑ 上'],['left','← 左'],['down','↓ 下'],['right','→ 右']]){const b=add('button',t,controls);b.type='button';b.style.minHeight='44px';b.onclick=()=>step(d);buttons.push(b)}
 const reset=add('button','重新开始');reset.type='button';reset.onclick=()=>{state=createGridState(map);render();board.focus()};
 function render(){cells.forEach((e,i)=>{const c=flat[i],coin=c==='C'&&!state.coins.includes(i);e.textContent=i===state.pos?'●':c==='#'?'■':coin?'◆':c==='G'?'旗':'';e.style.background=c==='#'?'#53645d':coin?'#f5d77a':c==='G'?'#9dd9bd':'#e8eee9';e.style.color='#142f24';e.setAttribute('aria-label',i===state.pos?'玩家':c==='#'?'墙':coin?'金币':c==='G'?'出口':'空地')});status.textContent=(state.won?'通关！':'收集全部金币后到达出口')+' · 金币 '+state.coins.length+'/'+total+' · 步数 '+state.moves;buttons.forEach(b=>b.disabled=state.won)}
 function step(d){state=moveGrid(map,state,d);render()}
 board.onkeydown=e=>{const d={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}[e.key];if(d){e.preventDefault();step(d)}};render();
}

export function standaloneGrid(raw){
 const map=validateGrid(raw),data=JSON.stringify(map).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>弱水百宝箱 · 离线迷宫</title><style>body{font:18px/1.6 system-ui;max-width:700px;margin:auto;padding:16px}button{font:inherit;padding:10px}</style><main id="game"></main><script>'+createGridState.toString()+'\n'+moveGrid.toString()+'\n('+mountGrid.toString()+')(document.getElementById("game"),'+data+');</script></html>';
}
export const sampleGrid={
  "version": 1,
  "title": "金币迷宫",
  "rows": [
    "S.C#",
    "##.#",
    "C..G"
  ]
};
