// Read-only catalog adapter for a new isolated business database. No auth or private data.
const ID=/^[a-z0-9][a-z0-9-]{0,63}$/;
const SUBJECTS=new Set(['math','physics','chemistry']);
const COLUMNS='id,subject,title,published_at';
const SQL=Object.freeze({
 d1:{get:`SELECT ${COLUMNS} FROM rs_public_catalog WHERE id=? AND published=1`,list:`SELECT ${COLUMNS} FROM rs_public_catalog WHERE subject=? AND published=1 AND id>? ORDER BY id LIMIT ?`},
 postgres:{get:`SELECT ${COLUMNS} FROM rs_public_catalog WHERE id=$1 AND published=1`,list:`SELECT ${COLUMNS} FROM rs_public_catalog WHERE subject=$1 AND published=1 AND id>$2 ORDER BY id LIMIT $3`}
});
const fail=(status,message)=>Object.assign(new Error(message),{status});
function item(row){
 if(!row||typeof row.id!=='string'||!ID.test(row.id)||!SUBJECTS.has(row.subject)||typeof row.title!=='string'||!row.title.trim()||row.title.length>512||typeof row.published_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(row.published_at))throw fail(503,'Catalog data unavailable');
 return {id:row.id,subject:row.subject,title:row.title,publishedAt:row.published_at};
}
export function createCatalogStore({backend,d1,postgres}={}){
 if(!Object.hasOwn(SQL,backend)||(backend==='d1'?typeof d1?.prepare!=='function':typeof postgres?.query!=='function'))throw fail(503,'Catalog backend unavailable');
 const sql=SQL[backend];
 async function rows(query,params,max){
  try{const result=backend==='d1'?(await d1.prepare(query).bind(...params).all()).results:(await postgres.query(query,params)).rows;
   if(!Array.isArray(result)||result.length>max)throw Error('Invalid response');return result.map(item);
  }catch{throw fail(503,'Catalog data unavailable')}
 }
 return Object.freeze({
  async get(id){if(typeof id!=='string'||!ID.test(id))throw fail(400,'Invalid catalog id');const found=await rows(sql.get,[id],1);if(found.length&&found[0].id!==id)throw fail(503,'Catalog data unavailable');return found[0]??null},
  async list({subject,after='',limit=20}={}){
   if(!SUBJECTS.has(subject)||typeof after!=='string'||after!==''&&!ID.test(after)||!Number.isInteger(limit)||limit<1||limit>50)throw fail(400,'Invalid catalog query');
   const found=await rows(sql.list,[subject,after,limit+1],limit+1);
   if(found.some((r,i)=>r.subject!==subject||r.id<=(i?found[i-1].id:after)))throw fail(503,'Catalog data unavailable');
   return {items:found.slice(0,limit),nextAfter:found.length>limit?found[limit-1].id:null};
  }
 });
}
