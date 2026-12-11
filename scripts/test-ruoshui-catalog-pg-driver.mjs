// Real driver acceptance ONLY against the disposable CI PostgreSQL service.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createCatalogPostgresPoolAdapter,CATALOG_POSTGRES_SQL as SQL} from '../cloudflare-rh/src/catalog-postgres-pool.mjs';
import {createCatalogStore} from '../cloudflare-rh/src/catalog-store.mjs';
import {createHyperdriveCatalog} from '../cloudflare-rh/src/catalog-hyperdrive.mjs';
import {setTimeout as delay} from 'node:timers/promises';
const env=process.env;
const port=Number(env.PGPORT);
if(env.GITHUB_ACTIONS!=='true'||env.RUOSHUI_PG_FIXTURE!=='disposable-ci-only'||env.PGHOST!=='127.0.0.1'||env.PGDATABASE!=='rs_catalog'||env.PGUSER!=='postgres'||env.PGPASSWORD!=='fixture-only'||!Number.isInteger(port)||port<1||port>65535||!env.RUOSHUI_PG_MODULE?.startsWith('/'))throw Error('Refusing real driver fixture outside disposable CI');
const {Client,Pool}=createRequire(import.meta.url)(env.RUOSHUI_PG_MODULE);
const config={host:'127.0.0.1',port,database:'rs_catalog',ssl:false,connectionTimeoutMillis:2000,query_timeout:6000,statement_timeout:5000};
const admin=new Client({...config,user:'postgres',password:'fixture-only'});
let pool,connected=false,owned=false,locked=false,n=0;
const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const releases=[],states=[],errors=[];
try{
 await admin.connect();connected=true;
 const check=await admin.query("SELECT current_database() AS db, session_user AS usr, current_user AS role, current_setting('server_version_num')::int AS version, to_regclass('public.rs_public_catalog') IS NULL AS empty_table, NOT EXISTS(SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='rs_catalog_reader') AS empty_role");
 const identity=check.rows[0];
 if(identity.db!=='rs_catalog'||identity.usr!=='postgres'||identity.role!=='postgres'||identity.version<160000||identity.version>=170000||!identity.empty_table||!identity.empty_role)throw Error('Refusing nonempty or unexpected fixture');
 await admin.query('BEGIN');
 await admin.query(await readFile(new URL('../cloudflare-rh/catalog-migrations/postgres/0001_public_catalog.sql',import.meta.url),'utf8'));
 await admin.query("CREATE ROLE rs_catalog_reader LOGIN PASSWORD 'fixture-reader-only' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS");
 await admin.query('GRANT USAGE ON SCHEMA public TO rs_catalog_reader');
 await admin.query('GRANT SELECT ON public.rs_public_catalog TO rs_catalog_reader');
 await admin.query("INSERT INTO public.rs_public_catalog VALUES ('a','math','代数',1,'2026-12-10T00:00:00Z'),('b','math','分析',1,'2026-12-10T00:00:00Z'),('c','math','草稿',0,'2026-12-10T00:00:00Z')");
 await admin.query('COMMIT');owned=true;
 pool=new Pool({...config,user:'rs_catalog_reader',password:'fixture-reader-only',max:1,idleTimeoutMillis:1000});
 pool.on('error',()=>errors.push('idle error'));
 const observedPool={async connect(){const client=await pool.connect();return {async query(sql,params){
  if(sql===SQL.get||sql===SQL.list){const s=await client.query("SELECT current_user AS role, current_setting('transaction_read_only') AS readonly, current_setting('statement_timeout') AS statement, current_setting('lock_timeout') AS lock");states.push(s.rows[0]);}
  try{return await client.query(sql,params)}catch(e){errors.push(e.code);throw e}
 },release(destroy){releases.push(destroy);client.release(destroy)}}}};
 const postgres=createCatalogPostgresPoolAdapter({pool:observedPool,statementTimeoutMs:1500,lockTimeoutMs:100});
 const store=createCatalogStore({backend:'postgres',postgres,timeoutMs:4000,maxInFlight:1});
 eq((await store.get('a')).title,'代数');eq(await store.get('c'),null);
 const first=await store.list({subject:'math',limit:1});eq(first.items.map(x=>x.id),['a']);eq(first.nextAfter,'a');
 const second=await store.list({subject:'math',after:'a',limit:1});eq(second.items.map(x=>x.id),['b']);eq(second.nextAfter,null);
 eq(states.length,4);for(const state of states)eq(state,{role:'rs_catalog_reader',readonly:'on',statement:'1500ms',lock:'100ms'});
 eq(releases,[false,false,false,false]);eq(pool.idleCount,1);
 await admin.query('BEGIN');locked=true;
 await admin.query('LOCK TABLE public.rs_public_catalog IN ACCESS EXCLUSIVE MODE');
 await assert.rejects(()=>store.get('a'),{status:503,message:'Catalog data unavailable'});n++;
 eq(errors,['55P03']);eq(releases.at(-1),true);eq(pool.totalCount,0);
 await admin.query('ROLLBACK');locked=false;
 eq((await store.get('b')).title,'分析');eq(pool.idleCount,1);eq(releases.at(-1),false);
 console.log('Real PostgreSQL 16 driver acceptance: '+n+' assertions passed');
 // Exercise the invocation-scoped adapter against real pg.Client and the same
 // disposable DB. This does not contact or emulate the Cloudflare proxy.
 const invocationClients=[],invocationStates=[],invocationErrors=[];
 class FixtureClient extends Client {
  constructor(options){
   super({...options,ssl:false,application_name:'rs_catalog_invocation_fixture',query_timeout:6000});
   this.endCount=0;invocationClients.push(this);
  }
  async query(sql,params){
   if(sql===SQL.get||sql===SQL.list){
    const state=await super.query("SELECT pg_backend_pid() AS pid, current_user AS role, current_setting('transaction_read_only') AS readonly, current_setting('statement_timeout') AS statement, current_setting('lock_timeout') AS lock");
    invocationStates.push(state.rows[0]);
   }
   try{return await super.query(sql,params)}catch(error){invocationErrors.push(error.code);throw error}
  }
  async end(){this.endCount++;return super.end()}
 }
 const binding={connectionString:'postgresql://rs_catalog_reader:fixture-reader-only@127.0.0.1:'+port+'/rs_catalog'};
 const invocation=createHyperdriveCatalog({binding,Client:FixtureClient,statementTimeoutMs:1500,lockTimeoutMs:100,timeoutMs:4000});
 const before=n;
 eq(invocationClients.length,0);
 eq((await invocation.get('a')).title,'代数');
 eq(await invocation.get('c'),null);
 const page=await invocation.list({subject:'math',limit:1});eq(page.items.map(x=>x.id),['a']);eq(page.nextAfter,'a');
 eq(invocationClients.length,3);eq(invocationClients.map(c=>c.endCount),[1,1,1]);
 await admin.query('BEGIN');locked=true;
 await admin.query('LOCK TABLE public.rs_public_catalog IN ACCESS EXCLUSIVE MODE');
 await assert.rejects(()=>invocation.get('a'),{status:503,message:'Catalog data unavailable'});n++;
 eq(invocationErrors,['55P03']);eq(invocationClients.at(-1).endCount,1);
 await admin.query('ROLLBACK');locked=false;
 eq((await invocation.get('b')).title,'分析');
 eq(invocationClients.length,5);eq(invocationClients.map(c=>c.endCount),[1,1,1,1,1]);
 eq(invocationStates.length,5);
 for(const {pid,...state} of invocationStates){
  eq(Number.isInteger(pid)&&pid>0,true);
  eq(state,{role:'rs_catalog_reader',readonly:'on',statement:'1500ms',lock:'100ms'});
 }
 // Check server-side cleanup, not just calls to Client.end(). A bounded poll
 // permits backend shutdown to finish; no retries of actual catalog queries.
 let remaining;
 for(let i=0;i<20;i++){
  const result=await admin.query("SELECT count(*)::int AS n FROM pg_catalog.pg_stat_activity WHERE application_name=$1",['rs_catalog_invocation_fixture']);
  remaining=result.rows[0].n;
  if(remaining===0)break;
  await delay(50);
 }
 eq(remaining,0);
 console.log('Real pg.Client invocation adapter acceptance: '+(n-before)+' assertions passed (loopback; not Cloudflare Hyperdrive)');

}finally{
 try{if(pool)await pool.end()}finally{
  try{if(connected&&(locked||!owned))await admin.query('ROLLBACK').catch(()=>{});
   if(owned){await admin.query('DROP TABLE public.rs_public_catalog');await admin.query('REVOKE USAGE ON SCHEMA public FROM rs_catalog_reader');await admin.query('DROP ROLE rs_catalog_reader')}
  }finally{await admin.end()}
 }
}
