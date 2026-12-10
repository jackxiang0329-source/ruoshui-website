// Read-only catalog adapter for a new isolated business database. No auth or private data.
import {createCatalogQueryBudget} from './catalog-query-budget.mjs';
const ID=/^[a-z0-9][a-z0-9-]{0,63}$/;
const SUBJECTS=new Set(['math','physics','chemistry']);
const COLUMNS='id,subject,title,published_at';
const SQL=Object.freeze({
 d1:{get:`SELECT ${COLUMNS} FROM rs_public_catalog WHERE id=? AND published=1`,list:`SELECT ${COLUMNS} FROM rs_public_catalog WHERE subject=? AND published=1 AND id>? ORDER BY id LIMIT ?`},
 postgres:{get:`SELECT ${COLUMNS} FROM public.rs_public_catalog WHERE id=$1 AND published=1`,list:`SELECT ${COLUMNS} FROM public.rs_public_catalog WHERE subject=$1 AND published=1 AND id>$2 ORDER BY id LIMIT $3`}
});
const fail=(status,message)=>Object.assign(new Error(message),{status});
function validTitle(value){
 // Count Unicode code points as SQL char_length does; reject NUL and ill-formed UTF-16.
 return typeof value==='string'&&value.length<=1024&&value.isWellFormed()&&!value.includes('\0')&&!!value.trim()&&[...value].length<=512;
}
function validDate(value){
 if(typeof value!=='string'||value.length!==20||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)||value.startsWith('0000'))return false;
 const time=new Date(value);return Number.isFinite(time.getTime())&&time.toISOString()===value.slice(0,-1)+'.000Z';
}
function item(row){
 if(!row||typeof row.id!=='string'||!ID.test(row.id)||!SUBJECTS.has(row.subject)||!validTitle(row.title)||!validDate(row.published_at))throw fail(503,'Catalog data unavailable');
 return {id:row.id,subject:row.subject,title:row.title,publishedAt:row.published_at};
}
export function createCatalogStore(config={}){
 if(!config||typeof config!=='object'||Array.isArray(config))throw fail(503,'Catalog backend unavailable');
 const {backend,d1,postgres,timeoutMs,maxInFlight}=config;
 if(typeof backend!=='string'||!Object.hasOwn(SQL,backend)||(backend==='d1'?typeof d1?.prepare!=='function':typeof postgres?.query!=='function'))throw fail(503,'Catalog backend unavailable');
 const sql=SQL[backend];
 let run;try{run=createCatalogQueryBudget({timeoutMs,maxInFlight})}catch{throw fail(503,'Catalog backend unavailable')}
 async function rows(query,params,max){
  try{const response=await run(()=>backend==='d1'?d1.prepare(query).bind(...params).all():postgres.query(query,params));
   if(backend==='d1'&&response?.success!==undefined&&response.success!==true)throw Error('Invalid response');
   const result=backend==='d1'?response?.results:response?.rows;
   if(!Array.isArray(result)||result.length>max)throw Error('Invalid response');
   const output=[];for(let i=0;i<result.length;i++){if(!Object.hasOwn(result,i))throw Error('Sparse response');output.push(item(result[i]))}return output;
  }catch{throw fail(503,'Catalog data unavailable')}
 }
 return Object.freeze({
  async get(id){if(typeof id!=='string'||!ID.test(id))throw fail(400,'Invalid catalog id');const found=await rows(sql.get,[id],1);if(found.length&&found[0].id!==id)throw fail(503,'Catalog data unavailable');return found[0]??null},
  async list(options={}){
   if(!options||typeof options!=='object'||Array.isArray(options))throw fail(400,'Invalid catalog query');
   const {subject,after='',limit=20}=options;
   if(!SUBJECTS.has(subject)||typeof after!=='string'||after!==''&&!ID.test(after)||!Number.isInteger(limit)||limit<1||limit>50)throw fail(400,'Invalid catalog query');
   const found=await rows(sql.list,[subject,after,limit+1],limit+1);
   if(found.some((r,i)=>r.subject!==subject||r.id<=(i?found[i-1].id:after)))throw fail(503,'Catalog data unavailable');
   return {items:found.slice(0,limit),nextAfter:found.length>limit?found[limit-1].id:null};
  }
 });
}
