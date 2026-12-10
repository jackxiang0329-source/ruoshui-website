import {validateGrid,sampleGrid} from './gameanything-grid.mjs';
import {previewMaze,exportMaze} from './gameanything-maze-view.mjs';
import {parseMazeRequest,generateMaze,verifyMaze} from './gameanything-maze-generator.mjs';
const $=id=>document.getElementById(id),input=$('gaGridInput'),status=$('gaGridStatus'),editor=$('gaGridEditor'),preview=$('gaGridPreview');
let revision=0;const route=$('gaMazeRoute');
function report(v){route.value=v.route.map(d=>({up:'↑',down:'↓',left:'←',right:'→'}[d])).join(' ');status.textContent='自动回放通关：'+v.coins+' 枚金币，'+v.moves+' 步（非最短路线保证）。'}
function shape(raw){if(!raw||raw.version!==1||typeof raw.title!=='string'||raw.title.length>100||!Array.isArray(raw.rows)||raw.rows.length<3||raw.rows.length>16)throw Error('地图尺寸或版本无效');const w=raw.rows[0]?.length;if(!Number.isInteger(w)||w<3||w>16||raw.rows.some(r=>typeof r!=='string'||r.length!==w||!/^[.#SCG]+$/.test(r)))throw Error('地图必须等宽且只含 . # S C G');return raw}
function raw(){if(input.value.length>8000)throw Error('地图文本超长');return shape(JSON.parse(input.value))}
const symbols={'.':'空地','#':'墙','S':'出生点','C':'金币','G':'出口'};
function draw(map){editor.replaceChildren();editor.style.cssText='display:grid;grid-template-columns:repeat('+map.rows[0].length+',minmax(0,1fr));max-width:540px;gap:2px';map.rows.forEach((row,y)=>[...row].forEach((c,x)=>{const b=document.createElement('button');b.type='button';b.textContent=c;b.setAttribute('aria-label','第 '+(y+1)+' 行第 '+(x+1)+' 列：'+symbols[c]);b.style.cssText='aspect-ratio:1;padding:0;min-width:0;font:inherit;color:#16352a;background:'+({'#':'#90a39a','S':'#b9dbff','G':'#a5dfbb','C':'#f4d77a','.':'#edf3ef'}[c]);b.onclick=()=>{try{const m=raw(),v=$('gaGridTile').value;if(!Object.hasOwn(symbols,v))return;const a=m.rows.map(r=>[...r]);if(v==='S'||v==='G')for(const r of a)for(let i=0;i<r.length;i++)if(r[i]===v)r[i]='.';a[y][x]=v;set({...m,rows:a.map(r=>r.join(''))});editor.children[y*m.rows[0].length+x]?.focus()}catch(e){status.textContent=e.message}};editor.append(b)}))}
function set(m){revision++;route.value='';input.value=JSON.stringify(m,null,2);preview.replaceChildren();draw(m);status.textContent='地图已修改，请检查可达性。'}
function attempt(fn){try{const m=validateGrid(raw());fn(m);status.textContent='地图校验通过：出口与全部金币可达。'}catch(e){status.textContent='地图无效：'+e.message}}
function save(text,name,type){const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
input.oninput=()=>{revision++;route.value='';editor.replaceChildren();preview.replaceChildren();status.textContent='JSON 已编辑，请刷新地图编辑器。'};
$('gaMazeGenerate').onclick=()=>{try{const map=generateMaze(parseMazeRequest($('gaMazeRequest').value)),result=verifyMaze(map);set(map);report(result)}catch(e){route.value='';status.textContent='生成失败：'+e.message}};
$('gaMazeVerify').onclick=()=>{try{report(verifyMaze(raw()))}catch(e){route.value='';status.textContent='自动验证失败：'+e.message}};
$('gaGridSample').onclick=()=>set(sampleGrid);
$('gaGridDraw').onclick=()=>{try{draw(raw());status.textContent='已刷新编辑器，尚未验证可达性。'}catch(e){status.textContent=e.message}};
$('gaGridFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const current=++revision;try{if(f.size>24000)throw Error('文件超长');const t=await f.text();if(current!==revision)return;if(t.length>8000)throw Error('文本超长');set(validateGrid(JSON.parse(t)))}catch(err){if(current===revision)status.textContent='导入失败：'+err.message}};
$('gaGridView').onchange=()=>{preview.replaceChildren();status.textContent='展示方式已切换；地图数据不变，请重新试玩。'};
$('gaGridPlay').onclick=()=>attempt(m=>previewMaze(preview,m,$('gaGridView').value));
$('gaGridJson').onclick=()=>attempt(m=>save(JSON.stringify(m,null,2),'ruoshui-maze.json','application/json'));
$('gaGridHtml').onclick=()=>attempt(m=>{const out=exportMaze(m,$('gaGridView').value);save(out.html,out.name,'text/html;charset=utf-8')});
set(sampleGrid);
