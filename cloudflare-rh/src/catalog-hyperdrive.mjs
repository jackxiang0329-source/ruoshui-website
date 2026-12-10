// Invocation-scoped Hyperdrive catalog. Binding and Client must come from trusted Worker code.
import {createCatalogStore} from './catalog-store.mjs';
import {createCatalogPostgresPoolAdapter} from './catalog-postgres-pool.mjs';
const invalid=()=>Error('Invalid catalog Hyperdrive configuration');
const unavailable=()=>Error('Catalog Hyperdrive connection unavailable');
export function createHyperdriveCatalog({binding,Client,connectionTimeoutMillis=2000,timeoutMs=4000,maxInFlight=1,statementTimeoutMs=2500,lockTimeoutMs=1000,admit}={}){
 const connectionString=binding?.connectionString;
 if(typeof Client!=='function'||typeof connectionString!=='string'||connectionString.length>8192||!Number.isInteger(connectionTimeoutMillis)||connectionTimeoutMillis<100||connectionTimeoutMillis>10000||!Number.isInteger(maxInFlight)||maxInFlight<1||maxInFlight>4)throw invalid();
 try{const url=new URL(connectionString);if(!['postgres:','postgresql:'].includes(url.protocol)||!url.hostname||!url.username||url.pathname.length<2||url.hash)throw invalid()}catch{throw invalid()}
 // No global pg Pool: Hyperdrive owns upstream pooling. New client per catalog operation.
 const pool={async connect(){
  let client,failed=false,closing;
  const close=()=>closing??=Promise.resolve().then(()=>client.end());
  try{
   client=new Client({connectionString,connectionTimeoutMillis});
   if(typeof client?.on!=='function'||typeof client?.connect!=='function'||typeof client?.query!=='function'||typeof client?.end!=='function')throw unavailable();
   client.on('error',()=>{failed=true});
   await client.connect();if(failed)throw unavailable();
   return {async query(sql,params){if(failed||closing)throw unavailable();const result=await client.query(sql,params);if(failed)throw unavailable();return result},release(){return close()}};
  }catch{if(typeof client?.end==='function')await close().catch(()=>{});throw unavailable()}
 }};
 try{
  const postgres=createCatalogPostgresPoolAdapter({pool,statementTimeoutMs,lockTimeoutMs});
  return createCatalogStore({backend:'postgres',postgres,timeoutMs,maxInFlight,admit});
 }catch{throw invalid()}
}
