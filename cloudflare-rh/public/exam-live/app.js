const $=id=>document.getElementById(id);
const names={analysis:'数学分析',calculus:'高等数学',linear:'线性代数',probability:'概率论',gaokao:'高考数学',competition:'数学竞赛',physics:'大学物理',chemistry:'大学化学',choice:'选择题',blank:'填空题',solution:'解答题'};
let configData=null,current=null,busy=false,mathReady=false,renderSeq=0;
const msg=t=>{$('message').textContent=t};
function element(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e}
function options(select,items){select.replaceChildren(...items.map(([v,t])=>{const o=element('option',t);o.value=v;return o}))}
function field(title,node){const l=element('label',title);l.append(node);return l}
function addGroup(){
 if($('groups').children.length>=12)return msg('最多12组题型');
 const div=element('div');div.className='group';
 const subject=element('select'),kind=element('select'),count=element('input'),points=element('input');
 subject.className='subject';kind.className='kind';count.className='count';points.className='points';
 options(subject,configData.tracks[$('track').value].subjects.map(x=>[x,names[x]||x]));
 options(kind,[['solution','解答题'],['choice','选择题'],['blank','填空题']]);
 for(const [n,v,max] of [[count,5,30],[points,15,40]]){n.type='number';n.min='1';n.max=String(max);n.value=String(v);n.required=true}
 const remove=element('button','删除本组');remove.type='button';remove.onclick=()=>{if($('groups').children.length>1)div.remove();else msg('至少保留一组题型')};
 div.append(field('学科',subject),field('题型',kind),field('题量',count),field('单题分值',points),remove);$('groups').append(div);
}
function updateTrack(){$('groups').replaceChildren();$('knowledge-label').hidden=$('track').value!=='analysis';$('knowledge').value='';addGroup()}
function split(s){return s.split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean)}
function formConfig(){return {track:$('track').value,seed:$('seed').value,duration:Number($('duration').value),difficultyMin:Number($('low').value),difficultyMax:Number($('high').value),topics:split($('topics').value),knowledgeCodes:split($('knowledge').value),groups:[...$('groups').children].map(g=>({subject:g.querySelector('.subject').value,kind:g.querySelector('.kind').value,count:Number(g.querySelector('.count').value),points:Number(g.querySelector('.points').value)}))}}
function controls(v){busy=v;for(const b of document.querySelectorAll('button'))b.disabled=v;for(const id of ['pdf-exam','pdf-answers'])$(id).disabled=v||!configData?.pdf_enabled}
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
  root.append(div);
 }
 try{if(!window.MathJax?.typesetPromise)throw Error('missing');await window.MathJax.typesetPromise([root]);if(seq!==renderSeq)return;mathReady=!root.querySelector('mjx-merror,[data-mjx-error]');$('math-warning').hidden=mathReady}catch{if(seq===renderSeq)$('math-warning').hidden=false}
}
$('add').onclick=addGroup;$('track').onchange=updateTrack;$('answers').onchange=render;
$('config').onsubmit=async e=>{e.preventDefault();if(busy)return;controls(true);current=null;$('preview').hidden=true;msg('正在请求正式组卷服务……');const config=formConfig();
 try{const p=await (await request('generate',{config})).json();if(p.ok!==true||!p.paper?.certifiedOnly||!p.paper?.strictRubric||!Array.isArray(p.paper.questions)||!/^[a-f0-9]{64}$/.test(p.paper.practice_digest||''))throw Error('正式组卷响应未通过契约校验');
 current={config,paper:p.paper};$('preview').hidden=false;$('answers').checked=false;$('paper-status').textContent='当前版本认证记录匹配；仍需人工审核数学内容与最终排版。';await render();msg('生成成功：'+p.paper.questions.length+'题 / '+p.paper.total+'分');
 }catch(err){msg(err.message)}finally{controls(false)}
};
async function download(format,solutions){if(!current||busy)return;controls(true);try{
 const res=await request('export',{config:current.config,digest:current.paper.practice_digest,format,solutions});
 if(format==='layout-preflight'){const p=await res.json();msg('排版预检：'+JSON.stringify(p).slice(0,1500));return}
 const expected=format==='pdf'?'application/pdf':'application/x-tex';if(!res.headers.get('content-type')?.startsWith(expected))throw Error('导出响应格式异常');
 if(format==='pdf'&&res.headers.get('x-pdf-envelope-checked')!=='yes')throw Error('PDF完整性回执缺失');
 const blob=await res.blob(),url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download=current.paper.id+(solutions?'-answers':'-exam')+'.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);msg('已导出；排版提示数：'+(res.headers.get('x-layout-advisory-count')||'未返回')+'。请检查公式、插图与分页。');
 }catch(err){msg(err.message)}finally{controls(false)}}
for(const format of ['tex','pdf'])for(const version of ['exam','answers'])$(format+'-'+version).onclick=()=>download(format,version==='answers');
$('layout').onclick=()=>download('layout-preflight',$('answers').checked);
$('print').onclick=()=>{if(mathReady)window.print();else msg('公式未完成排版，暂不打印；请下载TeX。')};
window.addEventListener('load',()=>{if(current)render()});
(async()=>{try{const c=await (await request('config')).json();if(c.ok!==true||c.contract!=='certified-practice-v1'||!c.tracks||!Object.keys(c.tracks).length)throw Error('正式后台接口版本不匹配');
 configData=c;options($('track'),Object.entries(c.tracks).map(([k,v])=>[k,v.label]));$('seed').value=Date.now().toString(36);updateTrack();$('config').hidden=false;$('status').textContent='正式组卷接口及认证表已响应；实际可出卷数量以组卷结果为准。'+(c.pdf_enabled?'云端PDF已配置开关，仍须实际验收。':'云端PDF未开启，可导出TeX。');controls(false);
 }catch(err){$('status').textContent='正式服务未就绪：'+err.message}})();
