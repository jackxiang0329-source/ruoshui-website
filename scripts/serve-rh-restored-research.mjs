// Loopback-only browser integration fixture: real Worker + actual SQLite, never Cloudflare.
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createHash} from 'node:crypto';
import worker from '../cloudflare-rh/src/worker.js';
const root=resolve('cloudflare-rh/public'),db=new DatabaseSync(':memory:');
for(const name of (await readdir('cloudflare-rh/migrations')).filter(x=>/^000[2-9]_open_math.*\.sql$/.test(x)).sort()){
 db.exec(await readFile('cloudflare-rh/migrations/'+name,'utf8'));
}
db.exec(await readFile('cloudflare-rh/security-migrations/0001_research_audit.sql','utf8'));
const token='a'.repeat(64),admin='fixture-admin-only',now=Date.now();
const agent='00000000-0000-4000-8000-000000000001',task='00000000-0000-4000-8000-000000000002';
db.prepare('INSERT INTO om_agents(id,name,token_hash,created_at) VALUES(?,?,?,?)').run(agent,'测试研究者',createHash('sha256').update(token).digest('hex'),now);
db.prepare('INSERT INTO om_tasks(id,problem_id,source_commit,title,statement_hash,kind,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(task,'fixture.task','a'.repeat(40),'真实数据库协作测试','b'.repeat(64),'proof',now,now);
const adapter={prepare(sql){let values=[];const s={bind(...v){values=v;return s},async first(){return db.prepare(sql).get(...values)||null},async all(){return {results:db.prepare(sql).all(...values)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...values).changes)}}}};return s},async batch(stmts){db.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
const env={DB:adapter,ADMIN_TOKEN:admin};
const origin='http://127.0.0.1:4178';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,origin);
  if(url.origin!==origin){res.writeHead(400).end();return}
  if(url.pathname.startsWith('/api/open-math/local/')){
   const parts=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>180000){res.writeHead(413).end();return}parts.push(chunk)}
   const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(typeof v==='string')headers.set(k,v);
   const response=await worker.fetch(new Request(url,{method:req.method,headers,...(req.method==='GET'||req.method==='HEAD'?{}:{body:Buffer.concat(parts)})}),env,{});
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  if(url.pathname.startsWith('/api/')){res.writeHead(503,{'Content-Type':'application/json'}).end('{"error":"fixture only"}');return}
  const file=resolve(root,'.'+(url.pathname.startsWith('/open-math/')?'/open-math.html':url.pathname));
  if(!file.startsWith(root+sep)||!(await stat(file)).isFile()){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(await readFile(file));
 }catch{res.writeHead(404).end()}
});
server.listen(4178,'127.0.0.1',()=>console.log('READY actual Worker and SQLite'));
