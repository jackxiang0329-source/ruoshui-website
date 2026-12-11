// Trusted maintenance probe. No driver imports, production connection discovery or writes.
const CHECK=`SELECT current_database()=$1 AS database_ok, current_user=$2 AS role_ok,
 NOT (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls) AS role_restricted,
 has_table_privilege('public.rs_public_catalog','SELECT') AS can_read,
 (has_table_privilege('public.rs_public_catalog','INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') OR has_any_column_privilege('public.rs_public_catalog','INSERT,UPDATE,REFERENCES') OR has_schema_privilege('public','CREATE')) AS can_write
 FROM pg_catalog.pg_roles r WHERE r.rolname=current_user`;
const SHAPE='SELECT id,subject,title,published_at FROM public.rs_public_catalog WHERE false';
const label=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,62}$/.test(x);
export async function probeCatalogPostgres({connect,expectedDatabase,expectedRole,timeoutMs=4000}={}){
 if(typeof connect!=='function'||!label(expectedDatabase)||!label(expectedRole)||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>10000)throw Error('Invalid catalog probe configuration');
 let timer,client,ended=false,closeTask;
 // Share one release attempt, even if close throws, rejects or outlives the deadline.
 function release(c){return closeTask??=Promise.resolve().then(()=>c.close());}
 function releaseQuietly(c){if(c)void release(c).catch(()=>{});}
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('deadline')),timeoutMs)});
 try{
  client=await Promise.race([Promise.resolve().then(connect).then(c=>{if(ended)releaseQuietly(c);return c}),timeout]);
  if(typeof client?.query!=='function'||typeof client?.close!=='function')throw Error('connection');
  const r=await Promise.race([client.query(CHECK,[expectedDatabase,expectedRole]),timeout]);
  const row=r?.rows?.[0];if(r?.rows?.length!==1||row?.database_ok!==true||row.role_ok!==true||row.role_restricted!==true||row.can_read!==true||row.can_write!==false)throw Error('privilege');
  const shape=await Promise.race([client.query(SHAPE,[]),timeout]);if(!Array.isArray(shape?.rows)||shape.rows.length!==0)throw Error('schema');
  await Promise.race([release(client),timeout]);
  return {ok:true,backend:'postgres',scope:'identity, selected role privileges and catalog columns only'};
 }catch{throw Error('Catalog PostgreSQL probe failed')}
 finally{ended=true;clearTimeout(timer);releaseQuietly(client)}
}
