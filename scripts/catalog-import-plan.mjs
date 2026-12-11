// Offline preview only. No network, SQL execution, credentials or production writes.
const sources=Object.freeze({
 'ruoshui-physics-bank':'physics',
 'ruoshui-chemistry-bank':'chemistry',
 'ruoshui-national-olympiads-bank':'math'
});
const invalid=()=>Error('Invalid catalog approval manifest');
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const identifier=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9-]{0,45}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const title=x=>typeof x==='string'&&x.length<=1024&&x.isWellFormed()&&!x.includes('\0')&&!!x.trim()&&[...x].length<=512;
function utc(x){if(typeof x!=='string'||x.length!==20||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x)||x.startsWith('0000'))return false;const d=new Date(x);return Number.isFinite(d.getTime())&&d.toISOString()===x.slice(0,-1)+'.000Z'}
export function planCatalogImport(manifest){
 if(!exact(manifest,['schema','items'])||manifest.schema!==1||!Array.isArray(manifest.items)||manifest.items.length>5000)throw invalid();
 const seen=new Set(),entries=[];
 for(const x of manifest.items){
  if(!exact(x,['source','revision','sourceId','title','publishedAt','review','rights','approvalRef'])||typeof x.source!=='string'||!Object.hasOwn(sources,x.source)||!sha(x.revision)||!identifier(x.sourceId)||!title(x.title)||!utc(x.publishedAt)||x.review!=='human-approved'||x.rights!=='metadata-redistribution-approved'||!identifier(x.approvalRef))throw invalid();
  const subject=sources[x.source],id=subject+'-'+x.sourceId.toLowerCase();
  if(seen.has(id))throw invalid();seen.add(id);
  entries.push({id,subject,title:x.title,publishedAt:x.publishedAt,source:x.source,revision:x.revision,sourceId:x.sourceId,approvalRef:x.approvalRef});
 }
 entries.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {schema:1,mode:'preview-only',count:entries.length,entries};
}
