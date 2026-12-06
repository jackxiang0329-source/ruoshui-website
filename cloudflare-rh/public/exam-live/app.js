import {slotsOf,matches,makePins,verifyPaper,replacementConfig} from './basket.js';
import {swapPositions,captureReference,readReferences,publicationReference} from './revisions.js';
const $=id=>document.getElementById(id);
const names={analysis:'数学分析',calculus:'高等数学',linear:'线性代数',probability:'概率论',gaokao:'高考数学',competition:'数学竞赛',physics:'大学物理',chemistry:'大学化学',choice:'选择题',blank:'填空题',solution:'解答题'};
let configData=null,current=null,busy=false,mathReady=false,renderSeq=0,basket=[],searchConfig=null,next=null,history=[],saved=[];
const STORAGE='rhmath-certified-references-v1';
const msg=t=>{$('message').textContent=t};
function element(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e}
function options(select,items){select.replaceChildren(...items.map(([v,t])=>{const o=element('option',t);o.value=v;return o}))}
function field(title,node){const l=element('label',title);l.append(node);return l}
function addGroup(){
 if($('groups').children.length>=12)return msg('最多12组题型');
 const div=element('div');div.className='group';
 const subject=element('select'),kind=element('select'),count=element('input'),points=element('input'),topic=element('input'),lo=element('input'),hi=element('input');topic.className='topic';topic.maxLength=160;lo.className='row-low';hi.className='row-high';for(const n of [lo,hi]){n.type='number';n.min='1';n.max='5';n.placeholder='沿用全卷'}
 subject.className='subject';kind.className='kind';count.className='count';points.className='points';
 options(subject,configData.tracks[$('track').value].subjects.map(x=>[x,names[x]||x]));
 options(kind,[['solution','解答题'],['choice','选择题'],['blank','填空题']]);
 for(const [n,v,max] of [[count,5,30],[points,15,40]]){n.type='number';n.min='1';n.max=String(max);n.value=String(v);n.required=true}
 const remove=element('button','删除本组');remove.type='button';remove.onclick=()=>{if($('groups').children.length>1){div.remove();renderBasket()}else msg('至少保留一组题型')};
 div.append(field('学科',subject),field('题型',kind),field('题量',count),field('单题分值',points),field('精确考点',topic),field('行最低难度',lo),field('行最高难度',hi),remove);$('groups').append(div);renderBasket();
}
function updateTrack(){options($('search-subject'),[['','不限'],...configData.tracks[$('track').value].subjects.map(k=>[k,names[k]||k])]);basket=[];searchConfig=null;next=null;$('search-results').replaceChildren();$('groups').replaceChildren();$('knowledge-label').hidden=$('track').value!=='analysis';$('knowledge').value='';addGroup()}
function split(s){return s.split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean)}
function formConfig(){return {track:$('track').value,seed:$('seed').value,duration:Number($('duration').value),difficultyMin:Number($('low').value),difficultyMax:Number($('high').value),topics:split($('topics').value),knowledgeCodes:split($('knowledge').value),groups:[...$('groups').children].map(g=>({subject:g.querySelector('.subject').value,kind:g.querySelector('.kind').value,count:Number(g.querySelector('.count').value),points:Number(g.querySelector('.points').value),...(g.querySelector('.topic').value.trim()?{topic:g.querySelector('.topic').value.trim()}:{}),...(g.querySelector('.row-low').value?{difficultyMin:Number(g.querySelector('.row-low').value)}:{}),...(g.querySelector('.row-high').value?{difficultyMax:Number(g.querySelector('.row-high').value)}:{})}))}}
function controls(v){busy=v;for(const b of document.querySelectorAll('button,input,select'))b.disabled=v;$('search-next').disabled=v||!next;for(const id of ['pdf-exam','pdf-answers'])$(id).disabled=v||!configData?.pdf_enabled;$('save-version').disabled=v||!current||configData?.versioned_pins!==true}
async function request(path,data){
 const res=await fetch('/api/exam/'+path,{credentials:'omit',cache:'no-store',...(data?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{})});
 if(!res.ok){const payload=await res.json().catch(()=>({}));throw Error(payload.error||'正式服务请求失败：'+res.status)}
 return res;
}
function line(parent,label,content){const p=element('p');p.append(element('strong',label),document.createTextNode(String(content??'')));parent.append(p)}
async function render(){
 if(!current)return;const seq=++renderSeq;mathReady=false;const root=$('paper'),paper=current.paper;
 window.MathJax?.typesetClear?.([root]);root.replaceChildren(element('h2',paper.title),element('p','满分 '+paper.total+' 分 · '+paper.duration+' 分钟 · '+paper.id));
 for(const q of paper.questions){const div=element('div');div.className='question';line(div,q.number+'.（'+q.points+'分） ',q.stem);
  for(const [i,opt] of (q.options||[]).entries())line(div,String.fromCharCode(65+i)+'. ',opt);
  if($('answers').checked){const a=element('div');a.className='answer';line(a,'答案：',q.answer);line(a,'解析：',q.explanation);
   if(q.rubric_status==='complete')for(const step of q.rubric||[])line(a,'评分（'+step.points+'分）：',step.criterion);else line(a,'评分：','缺失，需人工复核');div.append(a)}
  if(configData?.versioned_pins){const swap=element('button','换此题（其余锁定）');swap.type='button';swap.className='no-print';swap.disabled=busy;swap.onclick=()=>replaceQuestion(q.number);div.append(swap);for(const [label,target] of [['上移',q.number-1],['下移',q.number+1]])if(target>=1&&target<=paper.questions.length){const b=element('button',label);b.type='button';b.className='no-print';b.disabled=busy;b.onclick=()=>moveQuestion(q.number,target);div.append(b)}div.draggable=true;div.ondragstart=e=>{if(busy){e.preventDefault();return}e.dataTransfer.setData('text/plain',String(q.number));e.dataTransfer.effectAllowed='move'};div.ondragover=e=>{if(!busy)e.preventDefault()};div.ondrop=e=>{e.preventDefault();if(!busy)moveQuestion(Number(e.dataTransfer.getData('text/plain')),q.number)}}
  root.append(div);
 }
 try{if(!window.MathJax?.typesetPromise)throw Error('missing');await window.MathJax.typesetPromise([root]);if(seq!==renderSeq)return;mathReady=!root.querySelector('mjx-merror,[data-mjx-error]');$('math-warning').hidden=mathReady}catch{if(seq===renderSeq)$('math-warning').hidden=false}
}
$('add').onclick=addGroup;$('track').onchange=updateTrack;$('answers').onchange=render;
async function generate(c,reason='智能组卷'){
 controls(true);msg('正在核对认证题库与题目版本……');
 try{const data=await (await request('generate',{config:c})).json();verifyPaper(data,c);if(current&&configData?.versioned_pins){try{history.unshift(captureReference(current,{id:crypto.randomUUID(),name:'历史 · '+reason,createdAt:new Date().toISOString()}));history=history.slice(0,10)}catch{/* 旧卷引用不可保存不阻断已核验的新卷 */}}current={config:c,paper:data.paper};renderVersions();$('preview').hidden=false;$('answers').checked=false;$('paper-status').textContent='当前版本认证记录匹配；仍需人工审核内容与排版。';await render();msg('生成成功：'+data.paper.questions.length+'题 / '+data.paper.total+'分');}
 catch(err){msg(err.message+'；保留上一份成功试卷。')}finally{controls(false)}
}
$('config').onsubmit=async e=>{e.preventDefault();if(busy)return;try{const c=formConfig();const pins=makePins(c,basket);await generate({...c,...(pins.length?{pins}:{})})}catch(err){msg(err.message)}};
async function replaceQuestion(n){if(busy||!current)return;try{await generate(replacementConfig(current,n,crypto.randomUUID().replaceAll('-','')),'单题换题')}catch(err){msg(err.message)}}
async function moveQuestion(a,b){if(busy||!current||a===b)return;try{await generate(swapPositions(current,a,b,crypto.randomUUID().replaceAll('-','')),'题目排序')}catch(e){msg(e.message+'；原卷保持不变')}}
function storeVersions(rows){localStorage.setItem(STORAGE,JSON.stringify(rows));saved=rows;renderVersions()}
function renderVersions(){const root=$('versions');root.replaceChildren();for(const [kind,rows] of [['本次会话历史',history],['本机收藏版本',saved]]){root.append(element('h3',kind));if(!rows.length)root.append(element('p','暂无记录'));for(const v of rows){const row=element('div');row.className='basket-row';row.append(element('p',(v.favorite?'★ ':'')+v.name+' · '+v.createdAt+' · '+v.config.pins.length+'题'));const restore=element('button','重新核验并恢复');restore.type='button';restore.disabled=busy;restore.onclick=()=>{if(!busy)generate(v.config,'版本恢复')};row.append(restore);if(kind==='本机收藏版本'){const favorite=element('button',v.favorite?'取消收藏':'收藏');favorite.type='button';favorite.disabled=busy;favorite.onclick=()=>{try{storeVersions(saved.map(x=>x.id===v.id?{...x,favorite:!x.favorite}:x))}catch(e){msg(e.message)}};const del=element('button','删除本机记录');del.type='button';del.disabled=busy;del.onclick=()=>{try{storeVersions(saved.filter(x=>x.id!==v.id))}catch(e){msg(e.message)}};row.append(favorite,del)}root.append(row)}}}
$('save-version').onclick=()=>{if(!current||busy)return;try{if(saved.length>=20)throw Error('本机最多20个版本，请先删除旧记录');const name=$('version-name').value.trim()||'认证练习卷';const v=captureReference(current,{id:crypto.randomUUID(),name,createdAt:new Date().toISOString(),favorite:true});storeVersions([v,...saved]);msg('已保存本机版本引用；不含试题正文或答案，不云同步，恢复时需联网重新认证。')}catch(e){msg('保存失败：'+e.message)}};
$('clear-versions').onclick=()=>{if(busy)return;try{localStorage.removeItem(STORAGE);saved=[];history=[];renderVersions();msg('已清除本机保存版本和本次会话历史')}catch(e){msg(e.message)}};
function renderBasket(){const root=$('basket');root.replaceChildren();$('basket-count').textContent=basket.length+' 道已选题；锁题按认证版本生效';let c,slots;try{c=formConfig();slots=slotsOf(c)}catch(e){root.append(element('p','请先修正卷式：'+e.message));return}
 for(const entry of basket){const row=element('div');row.className='basket-row';row.append(element('p',entry.item.id+' · '+entry.item.topic+' · '+entry.item.points+'分'));const select=element('select');select.setAttribute('aria-label','锁定题位 '+entry.item.id);const allowed=slots.filter(s=>matches(entry.item,s,c)&&!basket.some(x=>x!==entry&&x.slot===s.number));options(select,[['0','请选择匹配题位'],...allowed.map(s=>[String(s.number),'第 '+s.number+' 题 · '+(names[s.kind]||s.kind)])]);select.value=allowed.some(s=>s.number===entry.slot)?String(entry.slot):'0';select.onchange=()=>{entry.slot=Number(select.value);renderBasket()};const remove=element('button','移出');remove.type='button';remove.onclick=()=>{basket=basket.filter(x=>x!==entry);renderBasket()};row.append(select,remove);root.append(row)}
}
function searchSettings(){const c=formConfig(),p=$('search-points').value;return {track:c.track,q:$('search-q').value.trim(),topic:$('search-topic').value.trim(),subject:$('search-subject').value,kind:$('search-kind').value,difficultyMin:c.difficultyMin,difficultyMax:c.difficultyMax,...(p?{points:Number(p)}:{}),limit:10}}
function renderSearch(items,append){const root=$('search-results');if(!append)root.replaceChildren();for(const item of items){const row=element('div');row.className='basket-row';row.append(element('strong',item.id+' · '+(names[item.subject]||item.subject)+' · '+(names[item.kind]||item.kind)+' · 难度 '+item.difficulty+' · '+item.points+'分'),element('p',item.topic+' · '+item.source),element('p',item.stemPreview));const b=element('button','加入试题篮');b.type='button';b.onclick=()=>{try{if(basket.some(x=>x.item.id===item.id))throw Error('题目已在篮中');const c=formConfig(),s=slotsOf(c).find(s=>matches(item,s,c)&&!basket.some(x=>x.slot===s.number));if(!s)throw Error('没有匹配的空余题位，请先调整卷式');basket.push({slot:s.number,item});renderBasket();msg('已锁定第 '+s.number+' 题；生成时重新核验认证')}catch(e){msg(e.message)}};row.append(b);root.append(row)}}
async function searchBank(more=false){if(busy)return;controls(true);try{const c=more?{...searchConfig,after:next}:searchSettings();if(!more){next=null;searchConfig=c;$('search-results').replaceChildren()}const d=await(await request('search',{config:c})).json();if(d.ok!==true||d.contract!=='certified-bank-search-v1'||!Array.isArray(d.items)||d.items.length>20||d.next!==null&&typeof d.next!=='string')throw Error('检索契约无效');for(const q of d.items)if(typeof q.id!=='string'||!Number.isSafeInteger(q.certificationId)||!/^[a-f0-9]{64}$/.test(q.contentSha256||'')||typeof q.stemPreview!=='string')throw Error('题目版本回执无效');next=d.next;renderSearch(d.items,more);msg(d.items.length?'已返回 '+d.items.length+' 道当前认证题':'未找到匹配题目；不使用演示题')}catch(e){next=null;msg(e.message)}finally{controls(false)}}
$('search-run').onclick=()=>searchBank();$('search-next').onclick=()=>{if(next)searchBank(true)};$('basket-clear').onclick=()=>{basket=[];renderBasket()};$('config').addEventListener('input',renderBasket);
async function download(format,solutions){if(!current||busy)return;controls(true);try{
 const res=await request('export',{config:current.config,digest:current.paper.practice_digest,format,solutions});
 if(format==='layout-preflight'){const p=await res.json();msg('排版预检：'+JSON.stringify(p).slice(0,1500));return}
 const expected=format==='pdf'?'application/pdf':'application/x-tex';if(!res.headers.get('content-type')?.startsWith(expected))throw Error('导出响应格式异常');
 if(format==='pdf'&&res.headers.get('x-pdf-envelope-checked')!=='yes')throw Error('PDF完整性回执缺失');
 const blob=await res.blob(),url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download=current.paper.id+(solutions?'-answers':'-exam')+'.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);msg('已导出；排版提示数：'+(res.headers.get('x-layout-advisory-count')||'未返回')+'。请检查公式、插图与分页。');
 }catch(err){msg(err.message)}finally{controls(false)}}
for(const format of ['tex','pdf'])for(const version of ['exam','answers'])$(format+'-'+version).onclick=()=>download(format,version==='answers');
$('layout').onclick=()=>download('layout-preflight',$('answers').checked);
$('teaching-export').onclick=()=>{if(busy||!current)return;try{const data=publicationReference(current),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),link=element('a');link.href=url;link.download='teaching-publication.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);msg('已导出发布配置（无题干或答案）。请在正式后台同源教师考试管理页导入；发布须重新核验认证摘要。')}catch(e){msg(e.message)}};
$('print').onclick=()=>{if(mathReady)window.print();else msg('公式未完成排版，暂不打印；请下载TeX。')};
window.addEventListener('load',()=>{if(current)render()});
(async()=>{try{const c=await (await request('config')).json();if(c.ok!==true||c.contract!=='certified-practice-v1'||!c.tracks||!Object.keys(c.tracks).length)throw Error('正式后台接口版本不匹配');
 configData=c;try{saved=readReferences(localStorage.getItem(STORAGE))}catch(e){msg('本机版本无法读取：'+e.message)}renderVersions();$('version-panel').hidden=c.versioned_pins!==true;options($('track'),Object.entries(c.tracks).map(([k,v])=>[k,v.label]));$('seed').value=Date.now().toString(36);updateTrack();$('config').hidden=false;$('bank-search').hidden=c.search_contract!=='certified-bank-search-v1'||c.versioned_pins!==true;$('status').textContent='正式组卷接口及认证表已响应；实际可出卷数量以组卷结果为准。'+(c.pdf_enabled?'云端PDF已配置开关，仍须实际验收。':'云端PDF未开启，可导出TeX。');controls(false);
 }catch(err){$('status').textContent='正式服务未就绪：'+err.message}})();
