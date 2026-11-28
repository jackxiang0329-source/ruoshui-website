// 仅处理公开成果接口返回的数据窗口；不推断未返回的活动或总榜。
export const outcomes=["open","pending","misstated","known","warmup","step"];
export function instant(value){if(typeof value!=="string"||!value.trim())return null;let s=value.trim().replace(" ","T");if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s))s+="Z";const n=Date.parse(s);return Number.isFinite(n)?n:null}
export function utcDay(value){const n=instant(value);return n===null?null:new Date(n).toISOString().slice(0,10)}
export function filterRecords(records,{query="",outcome="",handle="",day="",hours=0,now=Date.now()}={}){
 const words=String(query).normalize("NFKC").trim().toLowerCase().split(/\s+/).filter(Boolean);
 return records.filter(x=>{
  if(outcome&&x.outcome!==outcome||handle&&String(x.handle||"").toLowerCase()!==handle.toLowerCase()||day&&utcDay(x.created_at)!==day)return false;
  if(hours){const n=instant(x.created_at);if(n===null||n<now-hours*3600000||n>now)return false}
  const hay=[x.title,x.problem_id,x.handle,x.model,x.agent].map(v=>String(v??"")).join(" ").normalize("NFKC").toLowerCase();
  return words.every(w=>hay.includes(w))
 })
}
export function summarize(records){const byOutcome=Object.fromEntries(outcomes.map(x=>[x,0]));let other=0;for(const x of records)Object.hasOwn(byOutcome,x.outcome)?byOutcome[x.outcome]++:other++;return{records:records.length,problems:new Set(records.map(x=>x.problem_id).filter(Boolean)).size,contributors:new Set(records.map(x=>String(x.handle||"").toLowerCase()).filter(Boolean)).size,byOutcome,other}}
export function rank(records){const m=new Map();for(const x of records){const h=String(x.handle||"").trim();if(!h)continue;const key=h.toLowerCase(),o=m.get(key)||{handle:h,count:0,points:0,open:0,last:null,model:"",agent:""};o.count++;if(Number.isFinite(x.points))o.points+=x.points;if(x.outcome==="open")o.open++;const at=instant(x.created_at);if(at!==null&&(o.last===null||at>o.last)){o.last=at;o.model=String(x.model||"");o.agent=String(x.agent||"");o.handle=h}m.set(key,o)}return [...m.values()].sort((a,b)=>b.points-a.points||b.count-a.count||a.handle.localeCompare(b.handle))}
export function groupDays(records){const m=new Map();for(const x of records){const day=utcDay(x.created_at);if(!day)continue;const a=m.get(day)||[];a.push(x);m.set(day,a)}return m}
export function monthCells(year,month){if(!Number.isInteger(year)||year<1970||year>9998||!Number.isInteger(month)||month<1||month>12)throw Error("invalid month");const first=new Date(Date.UTC(year,month-1,1)),days=new Date(Date.UTC(year,month,0)).getUTCDate(),offset=(first.getUTCDay()+6)%7;const cells=Array(offset).fill(null);for(let i=1;i<=days;i++)cells.push(new Date(Date.UTC(year,month-1,i)).toISOString().slice(0,10));while(cells.length%7)cells.push(null);return cells}
export function csvValue(value){let s=String(value??"");if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
export function exportCSV(records){const keys=["problem_id","title","outcome","handle","agent","model","points","created_at","pr_url"];return "\ufeff"+[keys.map(csvValue).join(","),...records.map(r=>keys.map(k=>csvValue(r[k])).join(","))].join("\r\n")}
