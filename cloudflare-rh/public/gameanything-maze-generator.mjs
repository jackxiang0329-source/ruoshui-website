import {validateGrid,createGridState,moveGrid} from './gameanything-grid.mjs';
export function parseMazeRequest(text){
 if(typeof text!=='string'||text.length>200)throw Error('描述最多 200 字');
 const normalized=text.normalize('NFKC').trim();
 const m=normalized.match(/^(?:生成|创建|制作)?\s*(\d{1,2})\s*[×xX*]\s*(\d{1,2})\s*(?:的)?\s*(?:迷宫|地图)\s*[,，、;； ]*\s*(?:包含|含有|有|含|放入)?\s*(\d{1,3})\s*(?:枚|个)?金币(?:\s*[,，、;； ]*\s*种子\s*[:：=]?\s*(\d{1,10}))?\s*[。！!]?$/u);
 if(!m)throw Error('请使用：生成 9×9 迷宫，包含 5 枚金币，种子 42');
 const [width,height,coins,seed]=[Number(m[1]),Number(m[2]),Number(m[3]),m[4]===undefined?42:Number(m[4])];
 return {width,height,coins,seed};
}

export function generateMaze({width,height,coins,seed=42}={}){
 if(![width,height].every(n=>Number.isInteger(n)&&n>=3&&n<=16)||!Number.isInteger(coins)||coins<0||coins>254||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('尺寸、金币或种子超出范围');
 let rng=seed>>>0;const random=n=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return Math.floor(rng/4294967296*n)};
 const board=Array(width*height).fill('#'),start=0,stack=[start];board[start]='.';
 while(stack.length){const p=stack.at(-1),x=p%width,y=Math.floor(p/width),options=[];
 for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]]){const a=x+dx,b=y+dy,q=b*width+a;if(a>=0&&a<width&&b>=0&&b<height&&board[q]==='#')options.push([q,p+dx/2+dy/2*width]);}
 if(!options.length){stack.pop();continue}const [next,between]=options[random(options.length)];board[between]=board[next]='.';stack.push(next);}
 const goal=(2*Math.floor((height-1)/2))*width+2*Math.floor((width-1)/2);
 const available=board.map((c,i)=>c==='.'&&i!==start&&i!==goal?i:-1).filter(i=>i>=0);
 if(coins>available.length)throw Error('该尺寸的可用金币位置最多 '+available.length+' 个');
 for(let i=0;i<coins;i++){const j=i+random(available.length-i);[available[i],available[j]]=[available[j],available[i]];board[available[i]]='C'}
 board[start]='S';board[goal]='G';return validateGrid({version:1,title:'自动生成迷宫 · '+width+'×'+height+' · '+seed,rows:Array.from({length:height},(_,y)=>board.slice(y*width,(y+1)*width).join(''))});
}

export function verifyMaze(raw){
 const map=validateGrid(raw),flat=map.rows.join(''),w=map.rows[0].length,h=map.rows.length,goal=flat.indexOf('G');
 let state=createGridState(map);const route=[];
 function pathTo(targets){const queue=[state.pos],parent=new Map([[state.pos,null]]);let found=-1;
 for(let i=0;i<queue.length;i++){const p=queue[i];if(targets.has(p)){found=p;break}const x=p%w,y=Math.floor(p/w);
 for(const [d,dx,dy] of [['up',0,-1],['down',0,1],['left',-1,0],['right',1,0]]){const nx=x+dx,ny=y+dy,q=ny*w+nx;if(nx>=0&&nx<w&&ny>=0&&ny<h&&flat[q]!=='#'&&!parent.has(q)){parent.set(q,[p,d]);queue.push(q)}}}
 if(found<0)throw Error('无法找到通关路线');const path=[];for(let p=found;parent.get(p)!==null;){const [prev,d]=parent.get(p);path.push(d);p=prev}return path.reverse();
 }
 const all=[...flat].map((c,i)=>c==='C'?i:-1).filter(i=>i>=0);
 while(!state.won){const targets=new Set(all.filter(i=>!state.coins.includes(i)));if(!targets.size)targets.add(goal);const path=pathTo(targets);if(!path.length)throw Error('路线无进展');
 for(const d of path){const next=moveGrid(map,state,d);if(next===state)throw Error('路线回放无效');state=next;route.push(d);if(state.won)break}
 if(route.length>65536)throw Error('路线超出预算');
 }
 return {won:state.won,coins:state.coins.length,moves:state.moves,route};
}
