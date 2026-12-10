// Direct TLS PostgreSQL for trusted Node maintenance processes, not a Hyperdrive binding.
const invalid=()=>Error('Invalid catalog direct connection configuration');
const unavailable=()=>Error('Catalog direct pool unavailable');
const label=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,62}$/.test(x);
const hostname=x=>typeof x==='string'&&x.length<=253&&x.includes('.')&&x.split('.').every(s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(s))&&/[a-z]/i.test(x);
const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
export function createCatalogDirectPool({Pool,host,port=5432,database,user,password,ca,max=4,connectionTimeoutMillis=2000,onIdleError}={}){
 if(typeof Pool!=='function'||!hostname(host)||!integer(port,1,65535)||!label(database)||!label(user)||typeof password!=='string'||!password||password.length>4096||password.includes('\0')||!integer(max,1,16)||!integer(connectionTimeoutMillis,100,10000)||typeof onIdleError!=='function'||(ca!==undefined&&(typeof ca!=='string'||ca.length>65536||!ca.includes('-----BEGIN CERTIFICATE-----')||!ca.includes('-----END CERTIFICATE-----'))))throw invalid();
 // Build explicit options; never forward caller-provided SSL or connection strings.
 const ssl={rejectUnauthorized:true,servername:host,minVersion:'TLSv1.2'};
 if(ca!==undefined)ssl.ca=ca;
 let pool;
 try{
  pool=new Pool({host,port,database,user,password,ssl,max,connectionTimeoutMillis,idleTimeoutMillis:10000,maxLifetimeSeconds:300,statement_timeout:5000,lock_timeout:1000,idle_in_transaction_session_timeout:10000,application_name:'ruoshui_catalog_direct'});
  if(typeof pool?.connect!=='function'||typeof pool?.end!=='function'||typeof pool?.on!=='function')throw unavailable();
  pool.on('error',()=>{void Promise.resolve().then(()=>onIdleError('Catalog PostgreSQL idle connection error')).catch(()=>{})});
 }catch{throw unavailable()}
 let closing;
 return Object.freeze({
  async connect(){if(closing)throw unavailable();try{return await pool.connect()}catch{throw unavailable()}},
  close(){return closing??=Promise.resolve().then(()=>pool.end()).catch(()=>{throw unavailable()})}
 });
}
