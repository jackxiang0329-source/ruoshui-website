import assert from 'node:assert/strict';
import {createCatalogDirectPool} from '../cloudflare-rh/src/catalog-postgres-direct.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const bad=async(p)=>{await assert.rejects(p,{message:'Catalog direct pool unavailable'});n++};
let options,listener,ends=0,connects=0,events=[],failConnect=false,failEnd=false;
class Pool{constructor(o){options=o}on(event,fn){eq(event,'error');listener=fn}async connect(){connects++;if(failConnect)throw Error('private password');return {token:'client'}}async end(){ends++;if(failEnd)throw Error('private address')}}
const cfg={Pool,host:'db.example.test',database:'rs_catalog',user:'rs_catalog_reader',password:'synthetic-secret',onIdleError:s=>events.push(s)};
for(const extra of [{Pool:null},{host:'postgres://db.example.test'},{host:'127.0.0.1'},{host:'db..example'},{host:'db.example.test/path'},{host:'-db.example.test'},{port:0},{port:65536},{database:'bad db'},{user:'admin;sql'},{password:''},{password:'a\0b'},{max:0},{max:17},{connectionTimeoutMillis:0},{connectionTimeoutMillis:10001},{onIdleError:null},{ca:'invalid'}]){assert.throws(()=>createCatalogDirectPool({...cfg,...extra}),{message:'Invalid catalog direct connection configuration'});n++}
const p=createCatalogDirectPool({...cfg,ssl:{rejectUnauthorized:false},connectionString:'postgres://wrong'});
eq(options.ssl,{rejectUnauthorized:true,servername:'db.example.test',minVersion:'TLSv1.2'});eq(Object.hasOwn(options,'connectionString'),false);eq(options.max,4);eq(options.connectionTimeoutMillis,2000);eq(options.statement_timeout,5000);eq(options.idle_in_transaction_session_timeout,10000);eq(Object.isFrozen(p),true);
eq(await p.connect(),{token:'client'});failConnect=true;await bad(p.connect());failConnect=false;
listener(Error('synthetic-secret'));await new Promise(r=>setImmediate(r));eq(events,['Catalog PostgreSQL idle connection error']);
const first=p.close(),second=p.close();eq(first===second,true);await first;eq(ends,1);await bad(p.connect());eq(connects,2);
const ca='-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----';const q=createCatalogDirectPool({...cfg,ca,max:2,onIdleError(){throw Error('private')}});eq(options.ssl.ca,ca);eq(options.ssl.rejectUnauthorized,true);eq(options.max,2);listener(Error('private'));await new Promise(r=>setImmediate(r));failEnd=true;await bad(q.close());await bad(q.close());eq(ends,2);await bad(q.connect());
assert.throws(()=>createCatalogDirectPool({...cfg,Pool:class{constructor(){throw Error('private')}}}),{message:'Catalog direct pool unavailable'});n++;
console.log('Catalog direct TLS config: '+n+' assertions passed (mock pool, no network)');
