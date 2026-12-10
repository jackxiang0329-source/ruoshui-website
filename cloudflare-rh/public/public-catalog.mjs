const $=id=>document.getElementById(id);
const subject=$('subject'),limit=$('limit'),lookup=$('lookup'),status=$('status'),results=$('results'),previous=$('previous'),next=$('next'),page=$('page');
const names={math:'数学',physics:'物理',chemistry:'化学'};
const idPattern=/^[a-z0-9][a-z0-9-]{0,63}$/;
let epoch=0,controller,session=null,cursor=null,history=[],busy=false;
function controls(){previous.disabled=busy||!session||!history.length;next.disabled=busy||!session||cursor===null;results.setAttribute('aria-busy',String(busy));page.textContent=session&&!busy&&results.childElementCount?'第 '+(history.length+1)+' 页':''}
function render(items){results.replaceChildren();for(const item of items){const li=document.createElement('li'),h=document.createElement('h3'),p=document.createElement('p');h.textContent=item.title;p.textContent=names[item.subject]+' · '+item.id+' · '+item.publishedAt;li.append(h,p);results.append(li)}}
function validDate(value){
 if(typeof value!=='string'||value.length!==20||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)||value.startsWith('0000'))return false;
 const date=new Date(value);return Number.isFinite(date.getTime())&&date.toISOString()===value.slice(0,-1)+'.000Z';
}
function valid(item){return item&&typeof item.id==='string'&&idPattern.test(item.id)&&Object.hasOwn(names,item.subject)&&typeof item.title==='string'&&item.title.length<=1024&&item.title.isWellFormed()&&!item.title.includes('\0')&&!!item.title.trim()&&[...item.title].length<=512&&validDate(item.publishedAt)}
function reset(message){epoch++;controller?.abort();session=null;history=[];cursor=null;busy=false;render([]);status.textContent=message;controls()}
async function load(target,trail=[]){
 const seq=++epoch;controller?.abort();controller=new AbortController();const signal=controller.signal;busy=true;render([]);status.textContent='正在查询…';controls();
 const q=new URLSearchParams(target.id?{id:target.id}:{subject:target.subject,limit:String(target.limit),after:target.after});
 const controllerFor=controller;const timer=setTimeout(()=>controllerFor.abort(),8000);
 try{const response=await fetch('/api/public-catalog?'+q,{signal,credentials:'omit',cache:'no-store',redirect:'error'});if(seq!==epoch)return;if(signal.aborted)throw Error('deadline');
  if(response.status===404)throw Error(target.id?'未找到条目，或目录尚未启用。':'公开目录暂未启用。');
  if(response.status===429)throw Error('查询过于频繁，请稍后重试。');
  if(!response.ok)throw Error('目录暂时不可用，请稍后重试。');
  const data=await response.json();if(seq!==epoch)return;if(signal.aborted)throw Error('deadline');
  const items=target.id?[data?.item]:data?.items;const c=target.id?null:data?.nextAfter;
  if(!Array.isArray(items)||items.length>(target.id?1:target.limit)||items.some(x=>!valid(x))||(target.id?items[0].id!==target.id:items.some((x,i)=>x.subject!==target.subject||x.id<=(i?items[i-1].id:target.after)))||(c!==null&&(typeof c!=='string'||!items.length||items.length!==target.limit||c!==items.at(-1).id)))throw Error('目录返回的数据无效。');
  session=target.id?null:target;history=target.id?[]:trail;cursor=c;render(items);status.textContent=items.length?'本页 '+items.length+' 条公开目录。':'暂无已发布条目。';
 }catch(error){if(seq!==epoch)return;session=null;history=[];cursor=null;render([]);status.textContent=signal.aborted?'查询超时，请重试。':error instanceof Error&&['未找到条目，或目录尚未启用。','公开目录暂未启用。','查询过于频繁，请稍后重试。','目录暂时不可用，请稍后重试。','目录返回的数据无效。'].includes(error.message)?error.message:'查询失败，请稍后重试。'}
 finally{clearTimeout(timer);if(seq===epoch){busy=false;controls()}}
}
const browse=()=>load({subject:subject.value,limit:Number(limit.value),after:''});
function find(){const id=lookup.value.trim();if(!idPattern.test(id)){reset('请输入有效的条目编号（小写字母、数字及连字符）。');return}load({id})}
$('browse').addEventListener('click',browse);$('find').addEventListener('click',find);lookup.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();find()}});subject.addEventListener('change',browse);limit.addEventListener('change',browse);
next.addEventListener('click',()=>{if(!busy&&session&&cursor!==null)load({...session,after:cursor},[...history,session.after])});previous.addEventListener('click',()=>{if(!busy&&session&&history.length)load({...session,after:history.at(-1)},history.slice(0,-1))});controls();
