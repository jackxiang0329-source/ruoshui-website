import {readFile,writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {mergeIndexes,deduplicateSourceRows} from "../cloudflare-rh/public/open-math-global.js";
const read=async n=>JSON.parse(await readFile("dist-rh/"+n+".json","utf8"));
const [e,g,t,f,u,l,x]=await Promise.all(["open-math-erdos-index","open-math-global-index","open-math-thesis-index","open-math-formal-manifest","open-math-unsolved-index","open-math-research-links","open-math-text-search"].map(read));
const d=mergeIndexes([e,g,t],f,u,null,l,x);
assert.equal(d.sourceDedupBefore,d.rows.length+d.sourceDedupRemoved);
assert.equal(d.formalCount,2168);assert.equal(d.textCount,24825);assert.equal(d.researchLinkCount,57603);
const ids=new Set(d.rows.map(r=>r.id));assert.equal(ids.size,d.rows.length);
assert.equal(new Set(d.sourceDedup.map(a=>a.from)).size,d.sourceDedupRemoved);
for(const a of d.sourceDedup){assert.ok(!ids.has(a.from)&&ids.has(a.to));assert.ok(d.rows.find(r=>r.id===a.to).aliasIds.includes(a.from))}
assert.equal(deduplicateSourceRows(d.rows).removed,0);
const allAliases=d.rows.flatMap(r=>(r.aliasIds||[]).map(from=>({from,to:r.id})));
assert.equal(new Set(allAliases.map(x=>x.from)).size,allAliases.length);
assert.equal(allAliases.length,d.unsolvedAliases+d.researchLinkAliases+d.mathoverflowAliases+d.sourceDedupRemoved);
for(const a of allAliases)assert.ok(!ids.has(a.from)&&ids.has(a.to));
const candidateAudit=await read("open-math-text-audit");
const review=JSON.parse(await readFile("cloudflare-rh/vendor/research-text-context-review.json","utf8"));
assert.equal(review.revision,candidateAudit.revision);
const groups=new Map(candidateAudit.candidates.map(g=>[g.id,g]));
const reviewed=new Set();
for(const g of review.decisions){assert.ok(groups.has(g.id)&&!reviewed.has(g.id));reviewed.add(g.id);assert.deepEqual(g.records,groups.get(g.id).records);assert.equal(g.decision,"retain-pending-equivalence");assert.ok(g.noteZh)}
const result={schema:1,allAliases,contextReview:{reviewed:reviewed.size,pending:candidateAudit.candidates.length-reviewed.size,decisions:review.decisions},before:d.sourceDedupBefore,after:d.rows.length,merged:d.sourceDedupRemoved,aliases:d.sourceDedup,scope:"Source identity deduplication only; no claim of mathematical equivalence. All variants and original IDs retained as aliases.",previousCrossSourceAliases:{unsolved:d.unsolvedAliases,researchLinks:d.researchLinkAliases}};
await writeFile("dist-rh/open-math-source-dedup.json",JSON.stringify(result));
console.log("SOURCE_DEDUP "+JSON.stringify({before:result.before,after:result.after,merged:result.merged,previousCrossSourceAliases:result.previousCrossSourceAliases,allAliases:allAliases.length,contextReviewed:reviewed.size,contextPending:candidateAudit.candidates.length-reviewed.size}));
