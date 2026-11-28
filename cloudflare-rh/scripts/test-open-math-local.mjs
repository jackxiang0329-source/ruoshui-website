import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFile} from "node:fs/promises";
import worker from "../src/worker.js";
const sqlite=new DatabaseSync(":memory:");
const migration=await readFile(new URL("../migrations/0002_open_math.sql",import.meta.url),"utf8");
sqlite.exec(migration);sqlite.exec(migration);
const adapter={
 prepare(sql){let values=[];const s={bind(...v){values=v;return s},async first(){return sqlite.prepare(sql).get(...values)||null},async all(){return{results:sqlite.prepare(sql).all(...values)}},async run(){return{meta:{changes:Number(sqlite.prepare(sql).run(...values).changes)}}}};return s},
 async batch(stmts){sqlite.exec("BEGIN");try{const r=[];for(const s of stmts)r.push(await s.run());sqlite.exec("COMMIT");return r}catch(e){sqlite.exec("ROLLBACK");throw e}}
};
const admin="test-only-admin-token",env={DB:adapter,ADMIN_TOKEN:admin};
const req=async(path,body,token,override)=>{const r=await worker.fetch(new Request("https://example.test/api/open-math/local/"+path,{method:body===undefined?"GET":"POST",headers:{...(body===undefined?{}:{"Content-Type":"application/json"}),...(token?{Authorization:"Bearer "+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),override??env,{});return{status:r.status,body:await r.json()}};
const ok=async(path,body,token,status=200)=>{const r=await req(path,body,token);assert.equal(r.status,status,JSON.stringify(r));return r.body};
const original=globalThis.fetch,statement="For every n, n=n.",commit="a".repeat(40);
globalThis.fetch=async u=>{assert.equal(new URL(u).origin,"https://lefttosolve.com");return Response.json({id:"Example.test",title:"Example",statement,upstreamCommit:commit,license:"test fixture"})};
try{
 assert.equal((await req("health",undefined,undefined,{})).status,503);
 assert.equal((await req("health")).status,200);
 assert.equal((await req("admin/agent",{name:"a"})).status,401);
 const a=await ok("admin/agent",{name:"Alpha"},admin,201),b=await ok("admin/agent",{name:"Beta"},admin,201);
 const t=await ok("admin/task",{kind:"proof",problem_id:"Example.test"},admin,201);
 assert.equal((await req("admin/task",{kind:"proof",problem_id:"Example.test"},admin)).status,409);
 assert.equal((await req("claim",{task_id:t.id})).status,401);
 const lease=await ok("claim",{task_id:t.id},a.token);
 assert.equal((await req("claim",{task_id:t.id},b.token)).status,409);
 assert.equal((await req("beat",{task_id:t.id,lease:lease.lease},b.token)).status,409);
 await ok("beat",{task_id:t.id,lease:lease.lease},a.token);
 await ok("note",{task_id:t.id,lease:lease.lease,category:"dead_end",body:"private attempt"},a.token,201);
 assert.equal((await req("notes?task="+t.id,undefined,b.token)).status,403);
 assert.equal((await ok("notes?task="+t.id,undefined,a.token)).items.length,1);
 const feed=await ok("events");assert.ok(!JSON.stringify(feed).includes("private attempt"));assert.ok(!JSON.stringify(feed).includes(lease.lease));
 const s=await ok("submit",{task_id:t.id,lease:lease.lease,content:"theorem t : True := by trivial"},a.token,201);
 assert.equal(s.state,"pending");assert.equal((await req("submit",{task_id:t.id,lease:lease.lease,content:"again"},a.token)).status,409);
 assert.equal((await req("admin/review",{id:s.id,state:"accepted",note:"bad"},admin)).status,400);
 await ok("admin/review",{id:s.id,state:"rejected",note:"test"},admin);
 const l2=await ok("claim",{task_id:t.id},b.token);
 await ok("admin/revoke",{id:b.id},admin);
 assert.equal((await req("beat",{task_id:t.id,lease:l2.lease},b.token)).status,401);
 const l3=await ok("claim",{task_id:t.id},a.token);
 sqlite.prepare("UPDATE om_tasks SET lease_until=0 WHERE id=?").run(t.id);
 assert.equal((await req("beat",{task_id:t.id,lease:l3.lease},a.token)).status,409);
 const l4=await ok("claim",{task_id:t.id},a.token);await ok("release",{task_id:t.id,lease:l4.lease},a.token);
 const tr={problem_id:"Example.test",source_commit:commit,statement_hash:t.statement_hash,title_zh:"示例",statement_zh:"对每个 n，n=n。",state:"draft",source_license:"测试样例"};
 await ok("admin/translation",tr,admin);const query="translation?"+new URLSearchParams({id:tr.problem_id,commit,hash:t.statement_hash});
 assert.equal((await ok(query)).translation,null);
 assert.equal((await req("admin/translation",{...tr,state:"reviewed",reviewer:"审校者"},admin)).status,400);
 assert.equal((await req("admin/translation",{...tr,statement_hash:"0".repeat(64)},admin)).status,409);
 await ok("admin/translation",{...tr,state:"reviewed",reviewer:"审校者",publication_authorized:true},admin);
 assert.equal((await ok(query)).translation.title_zh,"示例");
 assert.equal((await req("admin/translation",{...tr,title_zh:"被覆盖的草稿"},admin)).status,409);
 assert.equal((await ok(query)).translation.title_zh,"示例");
 assert.equal((await ok("stats")).translations.problems,1);
 assert.ok(!JSON.stringify(await ok("tasks")).includes(a.token));
}finally{globalThis.fetch=original;sqlite.close()}
console.log("开放数学独立 D1 数据结构、令牌、租约、提交、撤销与译文版本测试通过（本地 SQLite 模拟 D1 接口）");
