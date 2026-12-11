// Adapter for a trusted, dedicated node-postgres-compatible pool. No driver import or DSN.
const COLUMNS='id,subject,title,published_at';
export const CATALOG_POSTGRES_SQL=Object.freeze({
 get:`SELECT ${COLUMNS} FROM public.rs_public_catalog WHERE id=$1 AND published=1`,
 list:`SELECT ${COLUMNS} FROM public.rs_public_catalog WHERE subject=$1 AND published=1 AND id>$2 ORDER BY id LIMIT $3`
});
const SETTINGS="SELECT pg_catalog.set_config('statement_timeout',$1,true), pg_catalog.set_config('lock_timeout',$2,true)";
const error=()=>Error('Catalog PostgreSQL query failed');
export function createCatalogPostgresPoolAdapter({pool,statementTimeoutMs=2500,lockTimeoutMs=1000}={}){
 if(typeof pool?.connect!=='function'||!Number.isInteger(statementTimeoutMs)||statementTimeoutMs<1||statementTimeoutMs>10000||!Number.isInteger(lockTimeoutMs)||lockTimeoutMs<1||lockTimeoutMs>statementTimeoutMs)throw Error('Invalid catalog pool configuration');
 return Object.freeze({async query(sql,params){
  const count=sql===CATALOG_POSTGRES_SQL.get?1:sql===CATALOG_POSTGRES_SQL.list?3:0;
  if(!count||!Array.isArray(params)||params.length!==count)throw error();
  let client,committed=false,result;
  try{
   client=await pool.connect();
   if(typeof client?.query!=='function'||typeof client?.release!=='function')throw error();
   if((await client.query('BEGIN READ ONLY',[]))?.command!=='BEGIN')throw error();
   if((await client.query(SETTINGS,[String(statementTimeoutMs),String(lockTimeoutMs)]))?.command!=='SELECT')throw error();
   result=await client.query(sql,params);
   if(result?.command!=='SELECT'||!Array.isArray(result.rows))throw error();
   if((await client.query('COMMIT',[]))?.command!=='COMMIT')throw error();
   committed=true;
  }catch{throw error()}
  finally{
   // Never return a connection with an uncertain transaction state to the pool.
   if(client&&typeof client.release==='function')try{await client.release(!committed)}catch{throw error()}
  }
  return {rows:result.rows};
 }});
}
