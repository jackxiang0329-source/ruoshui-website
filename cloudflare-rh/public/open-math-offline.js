// 断网时仅展示本站已有资料；不猜测上游状态、难度、奖金或活跃智能体数量。
const norm=x=>String(x??"").normalize("NFKC").toLowerCase().trim();
export function offlineCatalog(guides,params,rawQuery=""){
 const q=norm(rawQuery||params.get("q")),words=q.split(/\s+/).filter(Boolean);
 const field=params.get("field")||"",source=params.get("source")||"",kind=params.get("kind")||"",sort=params.get("sort")||"famous";
 const aliases={"Number Theory":["数论","组合数论","解析数论","代数数论"],"Combinatorics":["组合数学","组合数论"],"Graph Theory":["图论"],"Geometry":["几何","离散几何"],"Computer Science":["计算复杂性","计算机科学"],"Quantum Theory":["量子数学"],"Harmonic Analysis":["调和分析"],"Algebraic Geometry":["代数几何"],"General Topology":["拓扑"]};
 const fieldNames=field?(aliases[field]||[field]):null;
 const unavailable=!!kind||params.get("unsolved")==="1"||sort==="prize"||!!(source&&source!=="Erdős Problems");
 const rows=unavailable?[]:Object.entries(guides).filter(([id,g])=>{
  if(fieldNames&&!fieldNames.includes(g.field))return false;
  if(source==="Erdős Problems"&&!/^Erdos\d+\./.test(id))return false;
  const hay=norm([id,g.title,g.field,g.summary,g.caution].join(" "));
  return words.every(w=>hay.includes(w)||(/^erd[oő]s$/i.test(w)&&/^Erdos\d+\./.test(id))||(/^埃尔德什(?:问题)?$/.test(w)&&/^Erdos\d+\./.test(id)));
 }).map(([id,g])=>({id,title:g.title,fields:[g.field],excerpt:g.summary,offline:true,mode:g.mode||"guide"}));
 const limit=Math.max(1,Math.min(100,Number(params.get("limit"))||30)),offset=Math.max(0,Number(params.get("offset"))||0);
 return {total:rows.length,items:rows.slice(offset,offset+limit),offline:true,unsupported:unavailable,localTotal:Object.keys(guides).length,sortUnavailable:sort!=="famous"};
}
export function catalogNotice(data){
 if(data.offline)return "上游暂不可用，已切换至本站 "+data.localTotal+" 条中文资料（非完整原站目录）。"+(data.unsupported?" 当前筛选需要上游状态或来源数据，请清除类型/来源筛选或更改排序。":data.sortUnavailable?" 离线时不提供上游难度或活跃度排序。":"");
 if(data.stale)return "上游暂不可用，正在显示此前成功获取的目录缓存"+(data.cachedAt?"（"+data.cachedAt+"）":"")+"，状态与活跃数可能过期。";
 return "";
}
export async function readCatalog(guides,params,{signal,rawQuery="",fetcher=fetch}={}){
 try{
  const r=await fetcher("/api/open-math/problems?"+params,{signal});
  if(!r.ok)throw Object.assign(Error("HTTP "+r.status),{status:r.status});
  const d=await r.json();
  if(!Number.isSafeInteger(d.total)||d.total<0||!Array.isArray(d.items)||d.items.some(p=>typeof p.id!=="string"))throw Error("目录数据结构异常");
  return {...d,offline:false,stale:r.headers.get("X-Open-Math-Cache")==="stale",cachedAt:r.headers.get("X-Open-Math-Cached-At")||""};
 }catch(e){
  if(e.status&&e.status<500&&e.status!==429)throw e;
  return offlineCatalog(guides,params,rawQuery);
 }
}
