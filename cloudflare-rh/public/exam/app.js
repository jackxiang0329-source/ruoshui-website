// Isolated, local-only Vercel preview: no Cloudflare API, D1, auth or user uploads.
const $=(sel,root=document)=>root.querySelector(sel);
const $$=(sel,root=document)=>Array.from(root.querySelectorAll(sel));
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const names={analysis:'数学分析',math1:'数学一',math2:'数学二',math3:'数学三'};
const kinds={choice:'选择题',blank:'填空题',solution:'解答题'};
const slots={3:['choice','blank','solution'],4:['choice','blank','solution','solution'],5:['choice','choice','blank','solution','solution'],6:['choice','choice','blank','blank','solution','solution']};
const chapters=['导数及其应用','定积分','线性代数','函数极限','数列极限','数值计算','常用导数','定积分','数列收敛','连续函数','积分运算','线性方程组','无穷级数','导数计算'];
// Purpose-written demo exercises. Not a copy of the private question bank.
const templates=[
 {kind:'choice',stem:'设 $f(x)=x^3$，则 $f\'(2)=$（　）。',options:['$6$','$12$','$8$','$16$'],answer:'B，$f\'(2)=3\\cdot2^2=12$。',explanation:'由幂函数求导公式 $f\'(x)=3x^2$，代入 $x=2$ 得 $12$。'},
 {kind:'choice',stem:'定积分 $\\int_0^1 2x\\,dx$ 的值为（　）。',options:['$\\frac12$','$2$','$1$','$0$'],answer:'C，$1$。',explanation:'原函数为 $x^2$，故积分为 $1^2-0^2=1$。'},
 {kind:'choice',stem:'矩阵 $A=\\begin{pmatrix}2&0\\\\0&3\\end{pmatrix}$ 的行列式为（　）。',options:['$6$','$5$','$1$','$0$'],answer:'A，$6$。',explanation:'对角矩阵的行列式等于主对角线元素之积 $2\\cdot3=6$。'},
 {kind:'choice',stem:'极限 $\\lim_{x\\to0}\\dfrac{\\sin x}{x}$ 等于（　）。',options:['$0$','$-1$','不存在','$1$'],answer:'D，$1$。',explanation:'由第一重要极限可得结果为 $1$。'},
 {kind:'blank',stem:'计算 $\\displaystyle\\lim_{n\\to\\infty}\\frac{n}{n+1}=\\underline{\\qquad}$。',answer:'$1$',explanation:'分子分母同除以 $n$，得到 $\\frac{1}{1+1/n}\\to1$。'},
 {kind:'blank',stem:'计算 $\\displaystyle\\sum_{k=1}^{4}k=\\underline{\\qquad}$。',answer:'$10$',explanation:'直接相加：$1+2+3+4=10$。'},
 {kind:'blank',stem:'设 $f(x)=\\ln x$，则 $f\'(1)=\\underline{\\qquad}$。',answer:'$1$',explanation:'由 $f\'(x)=1/x$，取 $x=1$ 得 $1$。'},
 {kind:'blank',stem:'计算 $\\displaystyle\\int_0^2x\\,dx=\\underline{\\qquad}$。',answer:'$2$',explanation:'利用原函数 $x^2/2$，得 $2^2/2=2$。'},
 {kind:'solution',stem:'证明：任一实数单调递增且有上界的数列必收敛。',answer:'由实数完备性，数列收敛于其值域的上确界。',explanation:'设 $L=\\sup\\{a_n:n\\in\\mathbb N\\}$。任给 $\\varepsilon>0$，由上确界定义存在 $N$ 使 $a_N>L-\\varepsilon$。由于单调递增，对 $n\\ge N$ 有 $L-\\varepsilon<a_N\\le L$，从而 $a_n\\to L$。'},
 {kind:'solution',stem:'证明函数 $f(x)=x^2$ 在任意 $a\\in\\mathbb R$ 处连续。',answer:'$\\lim_{x\\to a}x^2=a^2=f(a)$。',explanation:'由恒等式 $x^2-a^2=(x-a)(x+a)$，当 $x\\to a$ 时有 $x-a\\to0$ 且 $x+a\\to2a$，故差值趋于 $0$，即连续。'},
 {kind:'solution',stem:'计算定积分 $\\displaystyle\\int_0^1 x^2\\,dx$，并写出主要步骤。',answer:'$\\frac13$',explanation:'由幂函数积分公式，$\\int x^2\\,dx=x^3/3+C$。因此 $\\int_0^1x^2\\,dx=[x^3/3]_0^1=1/3$。'},
 {kind:'solution',stem:'解线性方程组 $\\begin{cases}x+y=3,\\\\x-y=1.\\end{cases}$',answer:'$x=2,\\ y=1$。',explanation:'将两式相加得到 $2x=4$，故 $x=2$；代回第一式得 $y=1$。'},
 {kind:'solution',stem:'求等比级数 $\\displaystyle\\sum_{n=0}^{\\infty}\\left(\\frac12\\right)^n$ 的和。',answer:'$2$',explanation:'由于公比 $q=1/2$ 满足 $|q|<1$，用公式 $1/(1-q)$ 得 $2$。'},
 {kind:'solution',stem:'求 $f(x)=x^4$ 的导数，并说明所用求导法则。',answer:'$f\'(x)=4x^3$。',explanation:'采用幂函数求导公式 $\\frac{d}{dx}x^n=nx^{n-1}$，所以导数为 $4x^3$。'}
];
const tracks=Object.keys(names);
const bank=tracks.flatMap((track,i)=>templates.map((t,j)=>({
 ...t,id:track.toUpperCase()+'-SAMPLE-'+String(j+1).padStart(2,'0'),track,
 kind:t.kind,points:t.kind==='solution'?15:5,
 chapter:chapters[j],topic:chapters[j],
 subject:track==='analysis'?'数学分析':(j===2||j===11?'线性代数':'高等数学'),
 difficulty:1+(j%5),source:'原创公开演示题',certified:false
})));
const state={tab:'dashboard',track:'analysis',count:5,level:'balanced',
 query:'',bankTrack:'all',syllabusSearch:'',syllabusYear:'all',paper:null,paperA:null,paperB:null,
 locks:new Set(),showAnswers:false,selectedId:null,swapNumber:null,viewVariant:'A'};
const labels={dashboard:'系统概览',compose:'智能组卷',bank:'题库检索',papers:'试卷预览',syllabi:'考试大纲',admin:'后台管理'};
const pick=arr=>arr[Math.floor(Math.random()*arr.length)];
const shuffle=arr=>[...arr].map(item=>({item,r:Math.random()})).sort((a,b)=>a.r-b.r).map(x=>x.item);
const pad=(v)=>String(v).padStart(2,'0');
function say(message){
 const el=$('#toast');el.textContent=message;el.classList.add('show');
 clearTimeout(say.timeout);say.timeout=setTimeout(()=>el.classList.remove('show'),3400);
}
function drawMath(){
 if(window.MathJax?.typesetPromise){
  window.MathJax.typesetClear?.();
  window.MathJax.typesetPromise([$('#view')]).catch(()=>{$('#math-warning').hidden=false;});
 }
}
function heading(title,description,right=''){
 return '<div class="heading"><div class="row"><div><h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(description)+'</p></div><div class="actions no-print">'+right+'</div></div></div>';
}
function controls(items){return '<div class="actions">'+items.join('')+'</div>'}
function button(action,text,other='secondary',attrs=''){return '<button class="btn '+other+'" data-action="'+action+'" '+attrs+'>'+text+'</button>';}
function go(tab){state.tab=tab;state.selectedId=null;render();}
function generate(track,count,excludeIds=new Set(),pins={}){
 const kindsNeeded=slots[count];if(!kindsNeeded)throw Error('请选择3至6道题。');
 const selected=[];
 for(let i=0;i<kindsNeeded.length;i++){
  const kind=kindsNeeded[i],fixed=pins[i];
  let q;
  if(fixed){q=bank.find(x=>x.id===fixed&&x.track===track&&x.kind===kind);}
  else{
   const valid=bank.filter(x=>x.track===track&&x.kind===kind&&
    !excludeIds.has(x.id)&&!selected.some(v=>v.id===x.id));
   q=pick(valid);
  }
  if(!q||selected.some(x=>x.id===q.id))throw Error('可用演示题不足以满足当前锁题条件，请减少锁定或重新选择题数。');
  selected.push({...q,number:i+1});
 }
 const total=selected.reduce((sum,q)=>sum+q.points,0);
 return {id:'DEMO-'+Date.now().toString(36).toUpperCase()+'-'+Math.floor(Math.random()*10000),
  track,title:names[track]+'原创模拟练习卷',duration:count*18,
  questions:selected,total,created_at:new Date().toISOString(),demo_only:true};
}
function compose(){try{
 state.paper=generate(state.track,state.count);state.paperA=null;state.paperB=null;state.locks=new Set();
 state.showAnswers=false;state.swapNumber=null;state.viewVariant='A';go('papers');say('演示试卷生成成功：'+state.paper.questions.length+'题 · '+state.paper.total+'分');
}catch(e){say(e.message)}}
function summaryStats(){
 const qs=bank.filter(q=>q.track===state.track);
 return '<div class="grid">'+[
  ['公开演示题',bank.length,'仅供交互预览，不来自生产D1'],
  ['支持考试类别',4,'数学分析 · 数学一 · 数学二 · 数学三'],
  ['模拟题型',3,'选择题 / 填空题 / 解答题'],
  ['当前演示分支','V1.2.33','不连接正式认证或管理员后台']
 ].map(([l,v,f])=>'<section class="card"><p class="stat-label">'+l+'</p><div class="stat-number">'+v+'</div><p class="stat-foot">'+f+'</p></section>').join('')+'</div>';
}
function dashboard(){
 return heading('系统概览','模拟真实系统的交互流程，安全地体验主要界面')+summaryStats()+
 '<div class="two"><section class="card"><h2>快速开始</h2><div class="soft"><h3>生成一套示例试卷</h3><p class="muted" style="margin:10px 0 16px">选择数学分析或考研数学类别，使用原创演示题进行组合、换题和 A/B 卷对比。</p>'+
 button('compose-page','进入智能组卷','primary')+'</div><div style="margin-top:16px">'+button('bank-page','查看演示题库')+'</div></section>'+
 '<section class="card"><h2>系统状态</h2><table><tbody><tr><td>题库数据</td><td><span class="pill">公开演示样本</span></td></tr><tr><td>运行模式</td><td>浏览器静态模拟</td></tr><tr><td>人工认证</td><td><span class="pill warn">未连接</span></td></tr><tr><td>Cloudflare D1</td><td>未连接</td></tr><tr><td>导出方式</td><td>浏览器打印为 PDF</td></tr></tbody></table></section></div>'+
 '<div class="banner">本预览保留原系统深色侧栏与管理台风格。正式版的 D1 数据库、题源人工审核、后台登录、XeLaTeX 及 Cloudflare Browser Run 不能通过静态部署真实展示。</div>';
}
function composeView(){
 return heading('智能组卷','演示规则：按所选题型组合原创样题，自动计算总分并允许后续人工换题')+
 '<div class="two"><div class="card"><h2>试卷生成设置</h2><form id="compose-form">'+
 '<div class="field"><label for="track">考试类别</label><select name="track" id="track">'+tracks.map(t=>'<option value="'+t+'" '+(state.track===t?'selected':'')+'>'+names[t]+'</option>').join('')+'</select></div>'+
 '<div class="field"><label for="count">演示题目数量</label><select name="count" id="count">'+[3,4,5,6].map(n=>'<option value="'+n+'" '+(state.count===n?'selected':'')+'>'+n+' 道题</option>').join('')+'</select></div>'+
 '<div class="field"><label for="level">难度倾向（界面演示）</label><select name="level" id="level"><option value="balanced">均衡</option><option value="basic">基础</option><option value="advanced">提高</option></select></div>'+
 '<p class="muted small" style="margin-bottom:16px">此演示不使用正式卷式蓝图、不执行人工认证 SHA 核验，也不承诺考纲覆盖率。</p>'+
 '<button type="submit" class="btn">生成试卷 →</button></form></div>'+
 '<div class="card"><h2>组卷规则预览</h2><div class="soft"><h3>原创演示题型</h3><p class="muted" style="margin-top:12px">选择题与填空题：每题 5 分；解答题：每题 15 分。生成后可以查看答案、替换同类题目、锁定题号并创建 B 卷。</p></div><hr class="sep"><h3>正式版额外支持</h3><p class="muted" style="margin-top:12px">来源认证、院校模板、相似题指纹、审核工作台、D1 版本管理及真实 PDF 服务。这些服务未在免费静态预览中运行。</p></div></div>';
}
function questionInfo(q){
 return '<div class="q-body">'+escapeHtml(q.stem)+'</div>'+
 (q.options?.length?'<div style="margin-top:9px" class="q-body">'+q.options.map((x,i)=>'<div>'+String.fromCharCode(65+i)+'. '+escapeHtml(x)+'</div>').join('')+'</div>':'');
}
function detail(q,showSolution=true){
 return '<section class="card"><div class="row"><h2>'+escapeHtml(q.id)+'</h2><span class="pill">'+kinds[q.kind]+' · '+q.points+'分</span></div>'+
 '<p class="muted small" style="margin-bottom:13px">'+escapeHtml(names[q.track]+' / '+q.chapter+' / '+q.source)+'</p>'+
 questionInfo(q)+(showSolution?'<div class="q-sol"><strong>演示参考答案</strong><p>'+escapeHtml(q.answer)+'</p><p class="muted">'+escapeHtml(q.explanation)+'</p></div>':'')+'</section>';
}
function bankView(){
 let filtered=bank.filter(q=>(state.bankTrack==='all'||q.track===state.bankTrack)&&
  (!state.query||[q.id,q.stem,q.chapter,q.topic].join(' ').toLowerCase().includes(state.query.toLowerCase())));
 return heading('题库检索','可按考试类别和题干关键词查找演示样本；不会查询私有题库')+
 '<div class="card"><div class="two no-print"><div class="field"><label for="bankQuery">关键词 / 题号</label><input class="search-input" id="bankQuery" value="'+escapeHtml(state.query)+'" placeholder="例如：极限、积分、DEMO"></div>'+
 '<div class="field"><label for="bankTrack">考试类别</label><select id="bankTrack"><option value="all">全部类别</option>'+tracks.map(t=>'<option value="'+t+'" '+(state.bankTrack===t?'selected':'')+'>'+names[t]+'</option>').join('')+'</select></div></div>'+
 '<p class="muted small" style="margin-bottom:12px">共 '+filtered.length+' 道原创样本；所有题目均标注为“未进行正式人工认证”。</p>'+
 '<div class="table-scroll"><table><thead><tr><th>题号</th><th>类别</th><th>题型</th><th>题干摘要</th><th>操作</th></tr></thead><tbody>'+
 filtered.map(q=>'<tr><td>'+q.id+'</td><td>'+names[q.track]+'</td><td>'+kinds[q.kind]+'</td><td class="preview">'+escapeHtml(q.stem.slice(0,85))+'</td><td>'+button('inspect','查看','secondary tiny','data-id="'+q.id+'"')+'</td></tr>').join('')+'</tbody></table></div></div>'+
 (state.selectedId?detail(bank.find(q=>q.id===state.selectedId)):'');
}
function topicSummary(paper){
 const out={};for(const q of paper.questions)out[q.chapter]=(out[q.chapter]||0)+q.points;
 return Object.entries(out).sort((a,b)=>b[1]-a[1]);
}
function comparison(){
 if(!state.paperA||!state.paperB)return '';
 const a=state.paperA,b=state.paperB;
 const aset=new Set(a.questions.map(q=>q.id));
 const same=b.questions.filter(q=>aset.has(q.id)).length;
 const ta=Object.fromEntries(topicSummary(a)),tb=Object.fromEntries(topicSummary(b));
 const namesAll=[...new Set([...Object.keys(ta),...Object.keys(tb)])];
 return '<section class="card"><h2>A/B 卷重复率与章节对照 <span class="pill warn">仅演示编号比较</span></h2>'+
 '<p class="muted">共享题目 '+same+' / '+b.questions.length+'，重复率 '+(100*same/b.questions.length).toFixed(1)+'%。示例只比较编号，不代表数学上已经排除等价题。</p>'+
 '<div class="table-scroll" style="margin-top:14px"><table><thead><tr><th>章节</th><th>A卷分值</th><th>B卷分值</th><th>B−A</th></tr></thead><tbody>'+
 namesAll.map(n=>'<tr><td>'+escapeHtml(n)+'</td><td>'+(ta[n]||0)+'</td><td>'+(tb[n]||0)+'</td><td>'+((tb[n]||0)-(ta[n]||0))+'</td></tr>').join('')+'</tbody></table></div></section>';
}
function paperView(){
 const p=state.paper;
 if(!p)return heading('试卷预览','尚未生成演示试卷')+'<div class="card"><div class="banner">请先到智能组卷页面选择考试类别并生成试卷。</div>'+button('compose-page','立即组卷','primary')+'</div>';
 const tools=button('toggle-answers',state.showAnswers?'隐藏演示答案':'显示演示答案')+
 button('print','浏览器打印为 PDF')+button('download-json','导出演示 JSON');
 const title=names[p.track]+' · '+p.questions.length+' 道题 · '+p.total+' 分';
 return heading('试卷预览',title,tools)+
 (state.paperA&&state.paperB?'<div class="card no-print"><div class="row"><div><strong>A/B 卷切换</strong><p class="muted small">当前显示 '+state.viewVariant+' 卷（均为浏览器演示生成）</p></div><div class="actions">'+button('show-a','查看 A 卷','secondary',state.viewVariant==='A'?'disabled':'')+button('show-b','查看 B 卷','secondary',state.viewVariant==='B'?'disabled':'')+'</div></div></div>':'')+
 '<div class="card"><div class="row"><div><h2>'+escapeHtml(p.title)+(state.paperB?'（'+state.viewVariant+'卷）':'')+'</h2><p class="muted small">'+escapeHtml(p.id)+' · '+p.duration+'分钟 · '+p.total+'分 · 仅供体验</p></div><span class="pill warn">非正式考试题库</span></div></div>'+
 (state.viewVariant==='A'?'<div class="card no-print"><div class="row"><div><h3>锁题生成 B 卷</h3><p class="muted small">在试题旁勾选“保留到B卷”，其他题将使用不同编号的示例题。</p></div>'+button('make-b','生成 B 卷','primary')+'</div></div>':'')+
 (state.paperA&&state.paperB?comparison():'')+
 p.questions.map((q,i)=>'<article class="question"><div class="row"><div class="q-title">第 '+q.number+' 题 · '+kinds[q.kind]+'（'+q.points+'分）</div><span class="pill">'+escapeHtml(q.chapter)+'</span></div>'+questionInfo(q)+
 (state.showAnswers?'<div class="q-sol"><strong>参考答案：</strong>'+escapeHtml(q.answer)+'<p>'+escapeHtml(q.explanation)+'</p></div>':'')+
 '<div class="q-tools no-print">'+
 (state.viewVariant==='A'?'<label><input type="checkbox" data-lock="'+i+'" '+(state.locks.has(i)?'checked':'')+'> 保留到 B 卷</label>':'')+
 button('swap-open','换题','secondary tiny','data-number="'+i+'"')+
 (i>0&&p.questions[i-1].kind===q.kind?button('move-up','↑ 上移','secondary tiny','data-number="'+i+'"'):'')+
 (i<p.questions.length-1&&p.questions[i+1].kind===q.kind?button('move-down','↓ 下移','secondary tiny','data-number="'+i+'"'):'')+
 '</div>'+
 (state.swapNumber===i?'<div class="option-box no-print"><strong>可替换同题型示例题</strong><div class="muted small">只允许与当前题型、卷面分值相同且尚未在卷内出现的演示题。</div>'+
 bank.filter(x=>x.track===p.track&&x.kind===q.kind&&x.id!==q.id&&!p.questions.some(v=>v.id===x.id)).map(x=>'<div style="margin-top:9px">'+escapeHtml(x.id+' · '+x.chapter)+button('swap-do','选此题','secondary tiny','data-number="'+i+'" data-id="'+x.id+'"')+'</div>').join('')+
 '</div>':'')+'</article>').join('')+
 '<div class="callout no-print">导出提示：此预览版只使用浏览器“打印 → 保存为 PDF”，不代表真实 Cloudflare Browser Run、XeLaTeX 或人工审核导出已部署。</div>';
}
function syllabiView(){
 const payload=window.RUOSHUI_SYLLABI;
 if(!payload)return heading('考试大纲','官方目录数据未加载');
 const query=state.syllabusSearch.trim().toLowerCase(),year=state.syllabusYear;
 const refs=payload.records.filter(r=>(year==='all'||String(r.exam_year)===year)&&
  (!query||[r.institution,r.subject,r.subject_code].some(v=>v.toLowerCase().includes(query))));
 const counts=new Map();for(const r of payload.records){if(year==='all'||String(r.exam_year)===year)
  counts.set(r.institution,(counts.get(r.institution)||0)+1);}
 const schools=payload.schools.filter(n=>!query||n.toLowerCase().includes(query));
 return heading('考试大纲','2027统考数学与147所双一流院校的官方资料来源与待核验清单')
  +'<div class="callout">本页仅导入'+payload.schools.length+'所院校名录和'+payload.records.length+'条官方来源索引，核查'+payload.records.filter(x=>x.review_status==='summary_reviewed').length+'条考点摘要；不等于所有学校的完整考纲已导入。院校考纲应分年份、招生院系、专业和科目代码审核。</div>'
  +'<div class="grid">'+[['院校名录',147],['官方来源',payload.records.length],['有限摘要',payload.records.filter(x=>x.review_status==='summary_reviewed').length],['完整正文',0]].map(([n,x])=>'<div class="card"><div class="stat-label">'+n+'</div><div class="stat-number">'+x+'</div></div>').join('')+'</div>'
  +'<div class="card"><div class="two"><div class="field"><label>学校/科目</label><input id="syllabus-search" value="'+escapeHtml(state.syllabusSearch)+'"></div><div class="field"><label>考试年份</label><select id="syllabus-year"><option value="all">全部</option>'+[2027,2026].map(n=>'<option value="'+n+'" '+(String(n)===year?'selected':'')+'>'+n+'</option>').join('')+'</select></div></div>'+button('syllabus-filter','查询')+'</div>'
  +'<div class="card"><h2>官方原始来源（'+refs.length+'）</h2><div class="table-scroll"><table><thead><tr><th>院校/范围</th><th>年份与科目</th><th>核验进度</th><th>主要说明</th><th>来源</th></tr></thead><tbody>'
  +refs.map(r=>'<tr><td>'+escapeHtml(r.institution)+'</td><td>'+r.exam_year+' · '+escapeHtml(r.subject_code+' '+r.subject)+'</td><td>'+(r.review_status==='summary_reviewed'?'已核对简述':'来源已定位')+'</td><td class="preview">'+escapeHtml(r.summary)+'</td><td><a href="'+escapeHtml(r.source_url)+'" target="_blank" rel="noopener noreferrer">官方文件 ↗</a></td></tr>').join('')
  +'</tbody></table></div></div>'
  +'<div class="card"><div class="row"><h2>双一流学校名录（'+schools.length+'）</h2><a href="'+escapeHtml(payload.roster_source)+'" target="_blank" rel="noopener noreferrer">官方名录</a></div><p class="muted">以下“未导入”不等于学校没有数学考试科目。</p><div class="table-scroll"><table><thead><tr><th>学校</th><th>已登记科目来源</th><th>状态</th></tr></thead><tbody>'
  +schools.map(name=>'<tr><td>'+escapeHtml(name)+'</td><td>'+(counts.get(name)||0)+'</td><td>'+(counts.has(name)?'来源已登记':'待核验/未导入')+'</td></tr>').join('')
  +'</tbody></table></div></div>';
}
function adminView(){
 return heading('后台管理','只读功能展示：出于安全原因，此演示不接入正式管理员系统')+
 '<div class="callout"><strong>正式后台未开放。</strong> 私有来源索引、人工认证材料、管理员凭据和生产数据库均未部署到此静态演示。不能使用真实密码登录。</div>'+
 '<div class="grid" style="margin-top:18px">'+[
 ['题目管理','状态 / 权利 / 逐题编辑'],
 ['审核工作台','人工审题队列与缺口提示'],
 ['覆盖分析','考试类别 / 题型 / 分值'],
 ['认证与归档','逐题版本摘要和归档校验']
 ].map(([t,d])=>'<div class="card"><h3>'+t+'</h3><p class="muted small" style="margin-top:10px">'+d+'</p><p class="stat-foot">正式版专属 · 静态预览不执行</p></div>').join('')+'</div>';
}
function render(){
 $$('#nav [data-tab]').forEach(el=>el.classList.toggle('active',el.dataset.tab===state.tab));
 $('#breadcrumb').textContent='工作空间 / '+labels[state.tab];
 const view=state.tab==='dashboard'?dashboard():state.tab==='compose'?composeView():state.tab==='bank'?bankView():state.tab==='papers'?paperView():state.tab==='syllabi'?syllabiView():adminView();
 $('#view').innerHTML=view;
 drawMath();
}
document.addEventListener('click',ev=>{
 const tab=ev.target.closest('[data-tab]');
 if(tab){go(tab.dataset.tab);return}
 const b=ev.target.closest('[data-action]');if(!b)return;
 const action=b.dataset.action,i=Number(b.dataset.number);
 if(action==='syllabus-filter'){state.syllabusSearch=$('#syllabus-search').value;state.syllabusYear=$('#syllabus-year').value;return render()}
 if(action==='compose-page')return go('compose');
 if(action==='bank-page')return go('bank');
 if(action==='inspect'){state.selectedId=b.dataset.id;return render()}
 if(action==='toggle-answers'){state.showAnswers=!state.showAnswers;return render()}
 if(action==='print'){window.print();return}
 if(action==='download-json'){
  const blob=new Blob([JSON.stringify(state.paper,null,2)],{type:'application/json'});
  const uri=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=uri;a.download='ruoshui-demo-'+state.viewVariant+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(uri),4000);return;
 }
 if(action==='swap-open'){state.swapNumber=state.swapNumber===i?null:i;return render()}
 if(action==='swap-do'){
  const old=state.paper.questions[i],q=bank.find(x=>x.id===b.dataset.id);
  if(!old||!q||q.track!==state.paper.track||q.kind!==old.kind||q.points!==old.points||state.paper.questions.some(v=>v.id===q.id))return say('不能替换成不同题型或分值。');
  state.paper.questions[i]={...q,number:i+1};state.swapNumber=null;
  state.paper.id='DEMO-REVISED-'+Date.now().toString(36);
  state.paper.total=state.paper.questions.reduce((s,x)=>s+x.points,0);
  // A/B relationship invalidated on manual replacement; do not pretend pair is still certified.
  state.paperA=null;state.paperB=null;state.locks=new Set();state.viewVariant='A';
  say('已在浏览器中替换示例题（未保存至任何服务器）');return render();
 }
 if(action==='move-up'||action==='move-down'){
  const j=i+(action==='move-up'?-1:1),arr=state.paper.questions;
  if(j<0||j>=arr.length||arr[i].kind!==arr[j].kind)return say('只能在兼容题型间调整题序。');
  [arr[i],arr[j]]=[arr[j],arr[i]];
  state.paper.questions=arr.map((q,n)=>({...q,number:n+1}));
  state.paper.id='DEMO-REORDERED-'+Date.now().toString(36);
  state.paperA=null;state.paperB=null;state.viewVariant='A';state.locks.clear();
  say('题序已调整（仅浏览器演示）');return render();
 }
 if(action==='make-b'){
  try{
   const a=state.paperA||state.paper;
   if(state.locks.size>=a.questions.length)throw Error('不能全部锁定：至少要有一道题用于生成B卷。');
   const pins={},excluded=new Set(a.questions.map(q=>q.id));
   for(const i of state.locks)pins[i]=a.questions[i].id;
   const bpaper=generate(a.track,a.questions.length,excluded,pins);
   bpaper.title=names[a.track]+'原创模拟练习卷（B卷）';
   state.paperA=a;state.paperB=bpaper;state.paper=bpaper;state.viewVariant='B';
   state.showAnswers=false;state.swapNumber=null;
   say('B卷生成成功！未锁定的题号均已更换。');return render();
  }catch(e){return say(e.message)}
 }
 if(action==='show-a'){state.paper=state.paperA;state.viewVariant='A';state.swapNumber=null;return render()}
 if(action==='show-b'){state.paper=state.paperB;state.viewVariant='B';state.swapNumber=null;return render()}
});
document.addEventListener('change',ev=>{
 if(ev.target.matches('[data-lock]')){
  const n=Number(ev.target.dataset.lock);
  if(ev.target.checked)state.locks.add(n);else state.locks.delete(n);
 }
 if(ev.target.id==='bankTrack'){state.bankTrack=ev.target.value;state.selectedId=null;render();}
 if(ev.target.id==='track'){state.track=ev.target.value;}
 if(ev.target.id==='count'){state.count=Number(ev.target.value);}
});
document.addEventListener('input',ev=>{
 if(ev.target.id==='bankQuery'){
  const start=ev.target.selectionStart,query=ev.target.value;
  state.query=query;render();
  const el=$('#bankQuery');el.focus();el.setSelectionRange(start,start);
 }
});
document.addEventListener('submit',ev=>{
 if(ev.target.id==='compose-form'){ev.preventDefault();state.track=$('#track').value;state.count=Number($('#count').value);compose();}
});
window.addEventListener('load',()=>drawMath());
render();
