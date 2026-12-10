// Offline planning only: aggregate observations, no credentials, network or database writes.
const LIMITS=Object.freeze({free:500_000_000,paid:10_000_000_000});
const DOMAINS=new Set(['accounts','research','exam','workspace','audit','game']);
const LEVELS=['normal','watch','action','critical'];
function metric(value,valid){if(value===undefined||value===null)return null;if(!valid(value))throw Error('Invalid capacity metric');return value}
function finite(value){return typeof value==='number'&&Number.isFinite(value)&&value>=0}
export function assessStorageCapacity({plan,databases}={}){
 if(!Object.hasOwn(LIMITS,plan)||!Array.isArray(databases)||databases.length<1||databases.length>32)throw Error('Invalid capacity input');
 const maxBytes=LIMITS[plan],seen=new Set();
 const results=databases.map(row=>{
  if(!row||!DOMAINS.has(row.domain)||typeof row.slot!=='string'||!/^[a-z0-9-]{1,32}$/.test(row.slot)||seen.has(row.domain+':'+row.slot))throw Error('Invalid or duplicate database label');
  seen.add(row.domain+':'+row.slot);
  const bytes=metric(row.sizeBytes,x=>Number.isSafeInteger(x)&&x>=0),p95=metric(row.p95Ms,finite),overload=metric(row.overloadRate,x=>finite(x)&&x<=1);
  const signals=[],missing=[];let level=0;
  function signal(name,value,thresholds){if(value===null){missing.push(name);return}const score=thresholds.reduce((n,t)=>n+Number(value>=t),0);level=Math.max(level,score);if(score)signals.push({metric:name,level:LEVELS[score]})}
  signal('storage',bytes===null?null:bytes/maxBytes,[.6,.8,.95]);
  signal('latency',p95,[50,100,250]);signal('overload',overload,[.001,.01,.05]);
  return {domain:row.domain,slot:row.slot,usageRatio:bytes===null?null:bytes/maxBytes,level:level===0&&missing.length?'unknown':LEVELS[level],missing,signals};
 });
 return {plan,maxBytes,databases:results,complete:results.every(r=>r.missing.length===0),scope:'Advisory only; thresholds are proposed, not Cloudflare guarantees or migration authorization.'};
}
