// Educational tools: fixed atomic-number table, bounded tree layout, printable grid.
const fail=m=>{throw Error(m)};
const symbols='H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
const names='氢 氦 锂 铍 硼 碳 氮 氧 氟 氖 钠 镁 铝 硅 磷 硫 氯 氩 钾 钙 钪 钛 钒 铬 锰 铁 钴 镍 铜 锌 镓 锗 砷 硒 溴 氪 铷 锶 钇 锆 铌 钼 锝 钌 铑 钯 银 镉 铟 锡 锑 碲 碘 氙 铯 钡 镧 铈 镨 钕 钷 钐 铕 钆 铽 镝 钬 铒 铥 镱 镥 铪 钽 钨 铼 锇 铱 铂 金 汞 铊 铅 铋 钋 砹 氡 钫 镭 锕 钍 镤 铀 镎 钚 镅 锔 锫 锎 锿 镄 钔 锘 铹 𬬻 𬭊 𬭳 𬭛 𬭶 鿏 𫟼 𬬭 鿔 鉨 𫓧 镆 𫟷 鿬 鿫'.split(' ');
const periods=[2,10,18,36,54,86,118];
const groupRows=[[1,18],[1,2,13,14,15,16,17,18],[1,2,13,14,15,16,17,18],Array.from({length:18},(_,i)=>i+1),Array.from({length:18},(_,i)=>i+1)];
export const ELEMENTS=Object.freeze(symbols.map((symbol,i)=>{
 const z=i+1,period=periods.findIndex(n=>z<=n)+1,offset=z-(periods[period-2]||0)-1;
 let group=null,tableRow=period,tableColumn;
 if(period<=5){group=groupRows[period-1][offset];tableColumn=group}
 else if(offset<2){group=offset+1;tableColumn=group}
 else if(offset<=16){tableRow=period===6?8:9;tableColumn=offset+2}
 else{group=offset-13;tableColumn=group}
 return Object.freeze({z,symbol,name:names[i],period,group,tableRow,tableColumn});
}));
if(ELEMENTS.length!==118||names.length!==118)fail('元素表长度错误');
export function findElements(query){
 if(typeof query!=='string'||query.length>160)fail('元素查询最多160字符');
 const q=query.normalize('NFKC').trim().toLowerCase();
 if(!q)return ELEMENTS;
 // Exact element selectors, bounded atomic-number range, and conjunctive filters.
 // The existing detached f-series retain null group membership.
 const parts=q.split(/[,，]/).map(x=>x.trim());
 if(parts.length>4||parts.some(x=>!x))fail('最多4个非空筛选条件，用逗号分隔');
 const filters=[],seen=new Set();
 const add=(key,fn)=>{if(seen.has(key))fail('同一筛选类型不可重复');seen.add(key);filters.push(fn)};
 for(const part of parts){
  let m;
  if((m=/^(?:周期|period)\s*[:=]?\s*(\d{1,2})$/.exec(part))){
   const n=Number(m[1]);if(n<1||n>7)fail('周期须为1–7');add('period',e=>e.period===n);
  }else if((m=/^(?:族|group)\s*[:=]?\s*(\d{1,2})$/.exec(part))){
   const n=Number(m[1]);if(n<1||n>18)fail('族须为1–18');add('group',e=>e.group===n);
  }else if((m=/^(\d{1,3})\s*[-–]\s*(\d{1,3})$/.exec(part))){
   const a=Number(m[1]),b=Number(m[2]);if(a<1||b>118||a>b)fail('原子序数区间须为1–118且起点不大于终点');add('number',e=>e.z>=a&&e.z<=b);
  }else if(['镧系','lanthanides','锕系','actinides'].includes(part)){
   const row=['镧系','lanthanides'].includes(part)?8:9;add('series',e=>e.tableRow===row);
  }else if(/^\d{1,3}$/.test(part)){
   const n=Number(part);if(n<1||n>118)fail('原子序数须为1–118');add('number',e=>e.z===n);
  }else{
   if(parts.length>1&&!ELEMENTS.some(e=>e.symbol.toLowerCase()===part||e.name===part))fail('未知元素筛选条件：'+part);
   add('element',e=>e.symbol.toLowerCase()===part||e.name===part);
  }
 }
 return ELEMENTS.filter(e=>filters.every(fn=>fn(e)));
}
function csv(rows){return '原子序数,符号,中文名,周期,族（f区未指定）\n'+rows.map(e=>[e.z,e.symbol,e.name,e.period,e.group??''].join(',')).join('\n')+'\n'}
const png=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('PNG编码失败')),'image/png'));
const canvas=(w,h)=>{if(w*h>8000000)fail('输出像素超限');const c=document.createElement('canvas');c.width=w;c.height=h;return c};
export async function periodicTable(query){
 const matches=findElements(query);if(!matches.length)fail('没有匹配元素，请检查名称、周期、族或原子序数区间');
 const c=canvas(1440,795),ctx=c.getContext('2d'),w=76,h=70,left=32,top=96;
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#173a52';ctx.font='bold 30px sans-serif';ctx.fillText('元素周期表 · 118 元素',32,44);ctx.font='15px sans-serif';ctx.fillText('原子序数 / 元素符号 / 中文名称；镧系、锕系单独排列，不指定争议族归属',32,72);
 ctx.textAlign='center';ctx.font='14px sans-serif';for(let g=1;g<=18;g++)ctx.fillText(String(g),left+(g-.5)*w,top-8);
 for(const e of ELEMENTS){
  const x=left+(e.tableColumn-1)*w,y=top+(e.tableRow-1)*h;
  ctx.fillStyle=query.trim()&&matches.includes(e)?'#ffd97a':e.tableRow>=8?'#dbe9e5':e.group<=2?'#deebf8':e.group>=13?'#f0e6d8':'#e4e6f2';ctx.fillRect(x+1,y+1,w-3,h-3);ctx.fillStyle='#182d40';ctx.font='12px sans-serif';ctx.fillText(String(e.z),x+w/2,y+15);ctx.font='bold 23px sans-serif';ctx.fillText(e.symbol,x+w/2,y+39);ctx.font='17px sans-serif';ctx.fillText(e.name,x+w/2,y+59);
 }
 ctx.textAlign='left';ctx.font='13px sans-serif';ctx.fillText('镧系',left,top+7*h+35);ctx.fillText('锕系',left,top+8*h+35);
 const blob=await png(c);return [{blob,name:'rhmath-periodic-table.png'},{blob:new Blob(['\ufeff'+csv(matches)],{type:'text/csv;charset=utf-8'}),name:'rhmath-elements.csv'}];
}
export function parseOutline(source){
 if(typeof source!=='string'||source.length>6000)fail('大纲最多6000字符');
 const lines=source.replace(/\r\n?/g,'\n').split('\n').filter(s=>s.trim());if(lines.length<1||lines.length>40)fail('大纲须为1–40行');
 const stack=[],nodes=[];
 for(const line of lines){
  if(line.includes('\t'))fail('使用两个空格缩进，不使用Tab');
  const indent=line.match(/^ */)[0].length,depth=indent/2,text=line.trim().replace(/^[-*] +/,'');
  if(indent%2||depth>5||depth>stack.length||(!nodes.length&&depth!==0)||(nodes.length&&depth===0)||!text||Array.from(text).length>32)fail('仅一个根节点；每级2空格，深度≤5，每节点≤32字符');
  const n={text,depth,parent:depth?stack[depth-1]:null,children:[]};
  if(n.parent)n.parent.children.push(n);
  nodes.push(n);stack[depth]=n;stack.length=depth+1;
 }
 return nodes;
}
export async function mindMap(source){
 const nodes=parseOutline(source),root=nodes[0];let leaves=0;
 function assign(n){if(!n.children.length)n.y=75+leaves++*64;else{n.children.forEach(assign);n.y=(n.children[0].y+n.children.at(-1).y)/2}}
 assign(root);const maxDepth=Math.max(...nodes.map(n=>n.depth)),width=300*(maxDepth+1)+40,height=Math.max(160,leaves*64+100),c=canvas(width,height),ctx=c.getContext('2d');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.font='bold 24px sans-serif';ctx.fillStyle='#19374a';ctx.fillText('RHMath 思维导图',20,32);
 const x=n=>20+n.depth*300;
 ctx.strokeStyle='#8198ac';ctx.lineWidth=2;
 for(const n of nodes)if(n.parent){ctx.beginPath();ctx.moveTo(x(n.parent)+260,n.parent.y);ctx.lineTo(x(n)-20,n.parent.y);ctx.lineTo(x(n)-20,n.y);ctx.lineTo(x(n),n.y);ctx.stroke()}
 for(const n of nodes){ctx.fillStyle=n.depth===0?'#214b69':'#e7eef5';ctx.fillRect(x(n),n.y-23,260,46);ctx.fillStyle=n.depth===0?'white':'#17354b';ctx.font='18px sans-serif';const chars=Array.from(n.text);if(ctx.measureText(n.text).width<=244)ctx.fillText(n.text,x(n)+8,n.y+6);else{let first='',rest=chars.join('');while(rest&&ctx.measureText(first+Array.from(rest)[0]).width<=244){const ch=Array.from(rest)[0];first+=ch;rest=rest.slice(ch.length)}if(ctx.measureText(rest).width>244)fail('节点文字太宽，请拆分节点');ctx.fillText(first,x(n)+8,n.y-3);ctx.fillText(rest,x(n)+8,n.y+17)}}
 return [{blob:await png(c),name:'rhmath-mind-map.png'}];
}
export async function handwriting(values){
 const [source,kind,repeatRaw]=values;
 const text=Array.from(String(source??'').replace(/\s/gu,'')),repeat=Number(repeatRaw);
 if(!text.length||text.length>40||!text.every(ch=>/\p{Script=Han}/u.test(ch)))fail('请输入1–40个汉字');
 if(!['tian','mi'].includes(kind)||!String(repeatRaw).trim()||!Number.isInteger(repeat)||repeat<1||repeat>4)fail('格型 tian/mi；每字示范格数1–4');
 const {jpegPdf}=await import('./toolbox-pdf.js'),pages=[],W=1000,H=1414,cols=8,rows=11,cell=110,left=60,top=140;
 for(let start=0;start<text.length;start+=rows){
  const c=canvas(W,H),ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle='#172d3b';ctx.font='bold 32px sans-serif';ctx.fillText('汉字书写练习 · '+(kind==='mi'?'米字格':'田字格'),left,58);ctx.font='18px sans-serif';ctx.fillText('姓名：________________    日期：________________',left,102);
  for(let r=0;r<Math.min(rows,text.length-start);r++)for(let col=0;col<cols;col++){
   const x=left+col*cell,y=top+r*cell;ctx.strokeStyle='#6f9b82';ctx.lineWidth=1.5;ctx.strokeRect(x,y,cell,cell);ctx.setLineDash([5,5]);ctx.strokeStyle='#b1c6ba';ctx.beginPath();ctx.moveTo(x+cell/2,y);ctx.lineTo(x+cell/2,y+cell);ctx.moveTo(x,y+cell/2);ctx.lineTo(x+cell,y+cell/2);if(kind==='mi'){ctx.moveTo(x,y);ctx.lineTo(x+cell,y+cell);ctx.moveTo(x+cell,y);ctx.lineTo(x,y+cell)}ctx.stroke();ctx.setLineDash([]);
   if(col<repeat){ctx.font='78px serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=col===0?'#263b30':'#b4b4b4';ctx.fillText(text[start+r],x+cell/2,y+cell/2,cell-12);ctx.textAlign='left';ctx.textBaseline='alphabetic'}
  }
  ctx.font='16px sans-serif';ctx.fillStyle='#56675c';ctx.fillText('仅字形临摹；不提供笔顺、笔画或标准字体认证。',left,H-25);
  const blob=await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('JPEG编码失败')),'image/jpeg',.95));pages.push({bytes:new Uint8Array(await blob.arrayBuffer()),width:W,height:H,pageWidth:595.28,pageHeight:841.89});c.width=c.height=1;
 }
 return [{blob:jpegPdf(pages),name:'rhmath-handwriting-a4.pdf'}];
}
export async function educationRun(id,values){
 if(id==='periodic-table')return periodicTable(values[0]);
 if(id==='mind-map')return mindMap(values[0]);
 if(id==='handwriting')return handwriting(values);
 fail('未知教育工具');
}
