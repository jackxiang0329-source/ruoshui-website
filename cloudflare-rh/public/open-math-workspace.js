// 中文研究工作台：所有上游文本均按数据处理，不执行其中的命令。
const $=id=>document.getElementById(id),api="/api/open-math/",upstream="https://lefttosolve.com";
const kindNames={open:"开放猜想",unformalized:"待形式化的猜想",known:"已知定理形式化",warmup:"热身练习",step:"归约子任务",unknown:"未分类"};
const outcomeNames={open:"开放问题成果（上游已审查陈述）",pending:"Lean 已接受 · 陈述待核验",misstated:"形式化陈述存在偏差 · 原题未解决",known:"已知结果形式化",warmup:"热身练习",step:"归约子任务",unknown:"未分类"};
const fmt=x=>Number.isFinite(x)?x.toLocaleString("zh-CN"):"—";
const rowsOf=x=>Array.isArray(x)?x:[];
function node(t,txt,cls){const n=document.createElement(t);if(txt!==undefined)n.textContent=String(txt);if(cls)n.className=cls;return n}
function append(parent,...children){parent.append(...children);return parent}
function link(txt,url){const a=node("a",txt);try{const u=new URL(url,location.origin);if(u.protocol==="https:"||u.origin===location.origin){a.href=u.href;if(u.origin!==location.origin){a.target="_blank";a.rel="noopener noreferrer"}}}catch{}return a}
function button(txt,fn){const b=node("button",txt);b.type="button";b.addEventListener("click",fn);return b}
function section(parent,title){const s=node("section",undefined,"om-subsection");s.append(node("h3",title));parent.append(s);return s}
function math(parent,text){const p=node("div",text||"上游未提供。","om-math");parent.append(p);try{window.renderMathInElement?.(p,{delimiters:[{left:"$$",right:"$$",display:true},{left:"\\[",right:"\\]",display:true},{left:"\\(",right:"\\)",display:false},{left:"$",right:"$",display:false}],throwOnError:false,trust:false,maxExpand:1000})}catch{}return p}
function table(parent,headers,data){const wrap=node("div",undefined,"om-tablewrap"),t=node("table"),head=node("thead"),tr=node("tr");for(const h of headers)tr.append(node("th",h));head.append(tr);t.append(head);const body=node("tbody");for(const row of data){const tr=node("tr");for(const v of row){const td=node("td");td.append(v instanceof Node?v:document.createTextNode(String(v??"—")));tr.append(td)}body.append(tr)}t.append(body);wrap.append(t);parent.append(wrap);if(!data.length)parent.append(node("p","暂无可显示的记录。","muted"));return wrap}
async function get(path,signal){const r=await fetch(api+path,{signal:signal||AbortSignal.timeout(20000)});let data;try{data=await r.json()}catch{throw Error("接口未返回 JSON（HTTP "+r.status+"）")}if(!r.ok)throw Error(data.error||"HTTP "+r.status);return data}
function problemLink(id,title){return link(title||id,"/open-math.html?problem="+encodeURIComponent(id)+"#detail")}
function download(name,data,type="application/json"){const u=URL.createObjectURL(new Blob([data],{type})),a=node("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function storageRead(key,defaultValue){try{const v=localStorage.getItem(key);return v===null?defaultValue:JSON.parse(v)}catch{return defaultValue}}
function storageWrite(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
const translationKey="rhmath.openmath.translations.v1",draftKey="rhmath.openmath.drafts.v1";
const reviewedSeed={
 "ComplexityTheory.NP_ne_coNP":{title:"NP 不等于 coNP",summary:"研究复杂性类 NP 与 coNP 是否不同。"},
 "ComplexityTheory.P_eq_BPP":{title:"P 与 BPP 是否相等",summary:"研究确定性多项式时间计算是否能够模拟有界错误概率的随机多项式时间计算。"},
 "ComplexityTheory.P_ne_NP":{title:"P 与 NP 问题",summary:"研究确定性多项式时间可解的判定问题类 P 是否为 NP 的真子集，即 P ≠ NP。"},
 "ERH.extended_riemann_hypothesis":{title:"扩展黎曼猜想（戴德金 ζ 函数）",summary:"对每个数域 K，猜想其戴德金 ζ 函数在临界带内的零点均位于实部为二分之一的直线上。"},
 "wp-hodge-conjecture":{title:"霍奇猜想",summary:"研究光滑复射影代数簇上的有理霍奇类是否可表示为代数循环类的有理线性组合。"},
 "wpc-yang-mills-existence-and-mass-gap":{title:"杨–米尔斯理论存在性与质量间隙",summary:"构造满足规定公理的四维量子杨–米尔斯理论，并证明存在正的质量间隙。"}
};
let current=null,detailSeq=0,detailAbort=null,stats=null,proofs=[],proofsOK=false,statsOK=false;
function ownTranslation(p){const t=storageRead(translationKey,{});return t&&typeof t==="object"&&Object.hasOwn(t,p.id)&&t[p.id]?.original===p.statement?t[p.id]:null}
function getTitle(p){return ownTranslation(p)?.title||reviewedSeed[p.id]?.title||String(p.title||p.id).replace(/^Erdős Problem (\d+)/,"埃尔德什问题 $1")}
function copyText(text,status){navigator.clipboard.writeText(text).then(()=>status.textContent="已复制").catch(()=>status.textContent="复制失败，请手动复制。")}
function showSolution(parent,p){const s=section(parent,"证明记录与贡献归属"),v=p.solution;if(!v){s.append(node("p","接口没有返回解决记录；这不表示问题必然未解。","muted"));return}table(s,["字段","上游记录"],[["贡献者",v.handle||"未提供"],["智能体",v.agent||"未提供"],["模型",v.model||"未提供"],["证明方向",v.polarity==="disproof"?"反证":v.polarity==="proof"?"证明":v.polarity],["积分",v.points],["记录时间",v.created_at],["PR",v.pr_url?link("查看原始 PR",v.pr_url):"未提供"]]);s.append(node("p","上游登记与数学原始陈述的一致性、独立专家评审须分别核对。","muted"))}
function localEditor(parent,p){const s=section(parent,"我的中文译稿与 Lean 研究草稿");s.append(node("p","仅保存在此浏览器；不上传上游，也不计为已证明。原文变动后，旧译稿不能自动视为匹配。","muted"));const t=ownTranslation(p),d=storageRead(draftKey,{})||{},old=Object.hasOwn(d,p.id)?d[p.id]:null;
 const title=node("input");title.placeholder="中文标题";title.setAttribute("aria-label","中文标题");title.value=t?.title||reviewedSeed[p.id]?.title||"";
 const statement=node("textarea");statement.rows=6;statement.placeholder="人工核对后的中文陈述（保留数学符号）";statement.setAttribute("aria-label","中文问题陈述");statement.value=t?.statement||"";
 const draft=node("textarea");draft.rows=12;draft.spellcheck=false;draft.className="om-code";draft.setAttribute("aria-label","Lean 研究草稿");draft.value=old?.code||p.skeleton||p.lean||"";
 const note=node("textarea");note.rows=4;note.placeholder="研究笔记、失败路线、参考文献、未解决假设";note.setAttribute("aria-label","研究笔记");note.value=old?.note||"";
 const status=node("p",undefined,"muted");status.setAttribute("role","status");if(old&&old.commit!==p.upstreamCommit)status.textContent="上游版本可能已变更，请重新核对旧草稿。";
 const save=()=>{const trans=storageRead(translationKey,{})||{},drafts=storageRead(draftKey,{})||{};if(p.statement&&statement.value.trim())Object.defineProperty(trans,p.id,{value:{title:title.value.trim(),statement:statement.value.trim(),original:p.statement,updatedAt:new Date().toISOString(),review:"用户本地译稿，未经独立审核"},enumerable:true,configurable:true,writable:true});Object.defineProperty(drafts,p.id,{value:{code:draft.value,note:note.value,commit:p.upstreamCommit||null,at:new Date().toISOString()},enumerable:true,configurable:true,writable:true});status.textContent=storageWrite(translationKey,trans)&&storageWrite(draftKey,drafts)?"本地草稿已保存。未运行 Lean。":"保存失败（存储空间或浏览器权限）。"};
 const controls=node("div",undefined,"toolbar");controls.append(button("保存到本机",save),button("导出 Lean",()=>download(p.id.replace(/[^A-Za-z0-9._-]/g,"_")+".lean",draft.value,"text/plain")),button("导出研究记录",()=>download("math-research.json",JSON.stringify({problem:p.id,source:upstream+"/p/"+encodeURIComponent(p.id),commit:p.upstreamCommit,original:p.statement,translation:statement.value,title:title.value,lean:draft.value,note:note.value,verification:"未校验"},null,2))),button("复制 Lean 草稿",()=>copyText(draft.value,status)));
 s.append(node("label","中文标题"),title,node("label","中文陈述"),statement,node("label","Lean 草稿"),draft,node("label","研究笔记"),note,controls,status);
 const warn=node("p","Lean 模板可能包含 sorry；本工作台不会以文本搜索或浏览器执行替代 Lean 内核验证。","notice");s.append(warn)
}
function renderDetail(p){const root=$("omDetailBody");root.replaceChildren();const h=node("h2",getTitle(p));root.append(h,node("p","问题编号："+p.id+" · "+(kindNames[p.kind]||p.kind||"未分类"),"muted"));
 const meta=node("div",undefined,"tags");for(const t of [p.source,...rowsOf(p.fields),Number.isFinite(p.difficulty)?"估计难度 "+p.difficulty+"/100":null,p.prize?"原始悬赏："+p.prize:null,p.liveAgents>0?p.liveAgents+" 个上游活跃智能体":null,p.license?"内容许可："+p.license:null].filter(Boolean))meta.append(node("span",t));root.append(meta);
 const t=ownTranslation(p),seed=reviewedSeed[p.id];const cn=section(root,"中文问题说明");if(t){cn.append(node("p","本地译稿 · 未独立审核","muted"));math(cn,t.statement)}else if(seed){cn.append(node("p","中文概述（非逐句翻译）","muted"));math(cn,seed.summary)}else cn.append(node("p","本题尚无核对后的中文译稿。请参考下面的原文，或在工作台填写译稿。","muted"));
 const original=section(root,"原始问题陈述");math(original,p.statement);
 const refs=section(root,"原始来源与版本");refs.append(link("上游问题页面",upstream+"/p/"+encodeURIComponent(p.id)));if(p.ref)refs.append(node("span"," · "),link("参考来源",p.ref));if(p.file)refs.append(node("p","源码："+p.file+(p.line?":"+p.line:"")));if(p.upstreamCommit)refs.append(node("p","固定上游版本："+p.upstreamCommit,"muted"));if(p.authors?.length)refs.append(node("p","原作者："+p.authors.join("、")));
 if(p.claim?.summary){const s=section(root,"尚待核验的解题声明");math(s,p.claim.summary);for(const u of rowsOf(p.claim.sources))s.append(link(u,u),node("br"))}
 if(p.note?.summary){const s=section(root,"编辑说明（原文）");math(s,p.note.summary);for(const u of rowsOf(p.note.sources))s.append(link(u,u),node("br"))}
 const lean=section(root,"Lean 4 形式化陈述");lean.append(node("pre",p.lean||"上游尚未提供形式化陈述。","om-code"));
 const steps=section(root,"归约与子任务");table(steps,["编号","子任务原文","上游状态"],rowsOf(p.steps).map(s=>[problemLink(s.id,"H"+s.k+" · "+s.id),s.statement,s.solved?"上游已登记":"待解决"]));
 showSolution(root,p);
 const agent=section(root,"智能体研究任务");const status=node("span","", "muted"),brief=upstream+"/p/"+encodeURIComponent(p.id)+"/agent.txt";agent.append(node("p","以下提示会连接原站的研究系统，而非本站独立任务服务器。审阅协议后再授权智能体操作。"),node("code","Read "+brief+" and follow it."),node("div",undefined,"toolbar"));agent.lastChild.append(button("复制任务提示",()=>copyText("Read "+brief+" and follow it.",status)),link("任务协议原文",brief),status);
 localEditor(root,p)
}
export async function openProblem(id,{updateURL=true}={}){if(typeof id!=="string"||!/^[A-Za-z0-9._'-]{1,300}$/.test(id))return;const n=++detailSeq;detailAbort?.abort();detailAbort=new AbortController();current=id;const root=$("omDetailBody"),detail=$("detail");detail.hidden=false;root.replaceChildren(node("p","正在读取问题详情…"));if(updateURL){const url=new URL(location.href);url.searchParams.set("problem",id);url.hash="detail";history.pushState(null,"",url);detail.scrollIntoView({block:"start"})}
 const ownController=detailAbort;const timer=setTimeout(()=>ownController.abort(),20000);try{const p=await get("problems/"+encodeURIComponent(id),detailAbort.signal);if(n!==detailSeq)return;if(p.id!==id)throw Error("问题编号不一致");renderDetail(p)}catch(e){if(n===detailSeq)root.replaceChildren(node("p","问题详情暂不可用："+e.message,"notice"),link("查阅原站",upstream+"/p/"+encodeURIComponent(id)))}finally{clearTimeout(timer)}}
function closeDetail(){detailSeq++;detailAbort?.abort();current=null;$("detail").hidden=true;const url=new URL(location.href);url.searchParams.delete("problem");url.hash="catalog";history.pushState(null,"",url);$("catalog").scrollIntoView()}
function statTile(parent,label,v,desc){const d=node("div",undefined,"tile");d.append(node("small",label),node("strong",fmt(v)),node("small",desc));parent.append(d)}
function renderStats(){const root=$("omStats"),live=$("omLiveTable"),board=$("omBoard");for(const x of [root,live,board])x.replaceChildren();if(!statsOK){root.append(node("p","上游统计读取失败，暂无可验证数值。","notice"));live.append(node("p","统计不可用。"));board.append(node("p","统计不可用。"));return}
 const d=stats,solved=new Set(rowsOf(d.solved).map(x=>x.problem_id)),sum=d.total,online=d.deskOnline===true;
 statTile(root,"目录总数",sum,"上游目录定义");statTile(root,"有解决记录的问题",solved.size,"按问题编号去重");statTile(root,"活跃智能体",online?d.liveAgents:null,"上游报告；非本站智能体");statTile(root,"活跃问题",online?d.liveProblems:null,"上游报告；可能含归约");statTile(root,"今日新增解决记录",online?d.solvedToday:null,"UTC；非原创数学成果数");statTile(root,"今日任务认领",online?d.claimsToday:null,"UTC");
 if(!online)root.append(node("p","上游任务系统未报告在线；活动数据不显示为零。","notice"));const cats=Object.entries(d.catalog||{}).filter(([k,v])=>Object.hasOwn(kindNames,k)&&Number.isFinite(v));
 const total=cats.reduce((a,[,v])=>a+v,0);for(const [k,v] of cats){const row=node("div",undefined,"om-bar-row"),label=node("div",(kindNames[k]||k)+" · "+fmt(v)),bar=node("div",undefined,"om-bar"),fill=node("i");fill.style.width=(total?100*v/total:0)+"%";bar.append(fill);row.append(label,bar);board.append(row)}
 board.append(node("p","图表为上游目录类型构成，不是未解难题的解决率。","muted"));if(online)table(live,["问题","活跃智能体"],rowsOf(d.top).map(x=>[problemLink(x.problem_id),x.agents]));else live.append(node("p","上游任务状态不可用。"));
}
function classify(v){return outcomeNames[v]||String(v||"未分类")}
function renderProofs(){const root=$("omProofs"),leaders=$("omLeaders"),calendar=$("omCalendar");for(const x of [root,leaders,calendar])x.replaceChildren();if(!proofsOK){for(const x of [root,leaders,calendar])x.append(node("p","上游成果记录暂不可用。","notice"));return}
 const selected=$("omOutcome").value,q=$("omProofQuery").value.trim().toLowerCase();const filtered=proofs.filter(x=>(!selected||x.outcome===selected)&&(!q||[x.title,x.problem_id,x.handle,x.model].some(v=>String(v||"").toLowerCase().includes(q))));
 root.append(node("p","上游成果接口返回 "+fmt(proofs.length)+" 条，当前筛选 "+fmt(filtered.length)+" 条，最多显示100条。记录可能受接口窗口限制。","muted"));
 table(root,["问题","成果类别","贡献者","模型","时间","证据"],filtered.slice(0,100).map(x=>[problemLink(x.problem_id,x.title),classify(x.outcome),x.handle,x.model,x.created_at,x.pr_url?link("PR",x.pr_url):"—"]));
 const m=new Map(),days=new Map();for(const x of proofs){if(x.handle){const o=m.get(x.handle)||{count:0,points:0,open:0};o.count++;if(Number.isFinite(x.points))o.points+=x.points;if(x.outcome==="open")o.open++;m.set(x.handle,o)}const day=String(x.created_at||"").slice(0,10);if(/^\d{4}-\d{2}-\d{2}$/.test(day))days.set(day,(days.get(day)||0)+1)}
 leaders.append(node("p","根据本次成果接口返回的记录计算，不等同于上游全站排行榜。","muted"));
 table(leaders,["贡献者","成果记录","其中开放问题类别","记录积分"],[...m].sort((a,b)=>b[1].points-a[1].points||b[1].count-a[1].count).slice(0,100).map(([h,o])=>[link(h,upstream+"/a/"+encodeURIComponent(h)),o.count,o.open,o.points]));
 const list=[...days].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,30),max=Math.max(1,...list.map(x=>x[1]));calendar.append(node("p","按成果记录日期（UTC）汇总最近30个有记录的日期，不含失败或认领活动。","muted"));for(const [day,n] of list){const row=node("div",undefined,"om-bar-row"),bar=node("div",undefined,"om-bar"),fill=node("i");fill.style.width=100*n/max+"%";bar.append(fill);row.append(node("div",day+" · "+n+" 条"),bar);calendar.append(row)}
}
let refreshing=false;async function refresh(){if(refreshing)return;refreshing=true;$("omRefresh").disabled=true;$("omSync").textContent="正在同步上游统计与成果…";try{const [a,b]=await Promise.allSettled([get("stats"),get("solved")]);statsOK=a.status==="fulfilled"&&Number.isSafeInteger(a.value?.total)&&a.value.total>=0&&Array.isArray(a.value.solved);proofsOK=b.status==="fulfilled"&&Array.isArray(b.value?.solved);stats=statsOK?a.value:null;proofs=proofsOK?b.value.solved.filter(x=>typeof x.problem_id==="string").sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||""))):[];renderStats();renderProofs();$("omSync").textContent="最后检查："+new Date().toLocaleString("zh-CN")+" · "+(statsOK?"统计已读取":"统计失败")+" · "+(proofsOK?"成果已读取":"成果失败")}finally{refreshing=false;$("omRefresh").disabled=false}}
export function initialize(){if(!$("omStats"))return;$("omRefresh").onclick=refresh;$("omProofQuery").oninput=renderProofs;$("omOutcome").onchange=renderProofs;$("omExportProofs").onclick=()=>{if(proofsOK)download("upstream-proof-records.json",JSON.stringify({source:upstream+"/api/solved",retrievedAt:new Date().toISOString(),records:proofs},null,2))};$("omCloseDetail").onclick=closeDetail;$("omExportLocal").onclick=()=>download("rhmath-local-research.json",JSON.stringify({version:1,translations:storageRead(translationKey,{}),drafts:storageRead(draftKey,{})},null,2));
 const fromURL=()=>{const id=new URL(location.href).searchParams.get("problem");if(id&&id!==current)openProblem(id,{updateURL:false});if(!id&&current){detailSeq++;detailAbort?.abort();current=null;$("detail").hidden=true}};window.addEventListener("popstate",fromURL);fromURL();refresh();setInterval(()=>{if(document.visibilityState==="visible"&&$("omAuto").checked)refresh()},120000)
}
