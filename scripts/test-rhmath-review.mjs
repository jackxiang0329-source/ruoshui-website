import '../cloudflare-rh/public/research-review-core.js';
function reviewTests(api){
 let n=0;const ok=(x,m)=>{if(!x)throw Error(m);n++},bad=(f,m)=>{let failed=false;try{f()}catch{failed=true}ok(failed,m)};
 const row=(title,doi='')=>({title,authors:['Example'],year:2024,doi,journal:'Journal',url:''});
 let p=api.create('问题','纳入标准');p=api.addSource(p,'数据库A','检索词','2026-12-05',[row('study A','10.1234/a'),row('study B'),row('study C')]);
 p=api.addSource(p,'数据库B','检索词','2026-12-05',[row('duplicate A','https://doi.org/10.1234/A'),row('study D','10.1234/d')]);
 ok(api.replay(p).counts.duplicates===1,'DOI重复');bad(()=>api.append(p,{type:'duplicate',id:'2:2',canonical:'1:1',reason:'different DOI'}),'不同DOI拒绝');
 p=api.append(p,{type:'duplicate',id:'1:3',canonical:'1:2',reason:'全文核对同一记录'});ok(api.replay(p).counts.duplicates===2,'人工重复');
 const vote=(id,stage,reviewer,choice,reason='理由')=>({type:'vote',id,stage,reviewer,choice,reason});
 bad(()=>api.append(p,vote('1:3','title','A','include')),'重复不可投票');bad(()=>api.append(p,vote('1:1','fulltext','A','include')),'顺序保护');
 p=api.append(p,vote('1:1','title','A','include'));p=api.append(p,vote('1:1','title','B','exclude'));
 ok(api.replay(p).counts.conflicts===1,'分歧');bad(()=>api.append(p,vote('1:1','title','A','exclude')),'禁止覆盖');
 p=api.append(p,{type:'resolve',id:'1:1',stage:'title',choice:'include',reason:'裁决理由'});
 p=api.append(p,vote('1:1','fulltext','A','include'));p=api.append(p,vote('1:1','fulltext','B','include'));
 const extract={type:'extract',id:'1:1',design:'RCT',population:'adult',outcome:'=danger',effect:-.5,standardError:.1,reference:'p. 10'};
 bad(()=>api.append(p,{...extract,id:'1:2'}),'未纳入不提取');bad(()=>api.append(p,{...extract,standardError:0}),'标准误保护');
 p=api.append(p,extract);ok(api.replay(p).counts.included===1&&api.replay(p).counts.extracted===1,'纳入提取');ok(api.csv(p).includes("\"'=danger\"")&&api.csv(p).includes('"-0.5"'),'CSV注入与负数');
 p=api.append(p,vote('1:2','title','A','exclude'));p=api.append(p,vote('1:2','title','B','exclude'));const c=api.replay(p).counts;
 ok(c.identified===c.duplicates+c.titlePending+c.titleExcluded+c.titleIncluded&&c.titleIncluded===c.fulltextPending+c.fulltextExcluded+c.included,'数量闭合');
 ok(JSON.stringify(api.replay(p))===JSON.stringify(api.replay(JSON.parse(JSON.stringify(p)))),'导入往返');
 bad(()=>api.addSource(p,'x','q','2026-02-30',[row('x')]),'日期校验');bad(()=>api.replay({...p,events:[...p.events,{type:'bogus',id:'1:1'}]}),'非法事件');
 const large=api.addSource(api.create('Q','C'),'source','q','2026-12-05',Array.from({length:1000},(_,i)=>row('study '+i,'10.1234/x'+i)));
 ok(api.replay(large).counts.identified===1000,'千条题录');bad(()=>api.addSource(large,'s','q','2026-12-05',[row('extra')]),'上限保护');
 const start=Date.now();for(let i=0;i<20;i++)api.replay(large);return {assertions:n,thousandRecordReplayMeanMs:(Date.now()-start)/20};
}
console.log(JSON.stringify(reviewTests(globalThis.RHMathReview)));

import './rhmath-bibliography.js';
import {readFileSync} from 'node:fs';
function metaTests(api,bib,registered){
 let count=0;const ok=(x,msg)=>{if(!x)throw Error(msg);count++},bad=(fn,msg)=>{let caught=false;try{fn()}catch{caught=true}ok(caught,msg)};
 const ris='TY  - JOUR\nTI  - First\nAU  - Test\nPY  - 2024\nDO  - 10.1234/a\nER  - \n\nTY  - JOUR\nTI  - Second\nER  - \n\nTY  - JOUR\nTI  - Third\nER  - \n';
 const source=bib.parseRIS(ris).records;ok(source.length===3,'actual RIS parse');
 let p=api.addSource(api.create('问题','标准一\n标准二'),'source','query','2026-12-05',source);
 ok(p.criteria==='标准一 标准二','multiline criteria');
 const ids=['1:1','1:2','1:3'];for(const [i,id] of ids.entries()){
  for(const stage of ['title','fulltext'])for(const reviewer of ['A','B'])p=api.append(p,{type:'vote',id,stage,reviewer,choice:'include',reason:''});
  p=api.append(p,{type:'extract',id,design:'trial',population:'test',outcome:'log RR',effect:i+1,standardError:.5,reference:'Table 1'});
 }
 const plan=api.metaPlan(p,ids,true);ok(JSON.stringify(plan.project.jobs[0].parameters)==='{"effects":[1,2,3],"variances":[0.25,0.25,0.25]}','exact mapping');
 ok(plan.evidence.length===3&&plan.evidence[0].doi==='10.1234/a'&&plan.evidence[0].reference==='Table 1','provenance');
 const manifest=plan.project.jobs[0];ok(manifest.operation===registered.operation&&manifest.engine===registered.engine&&Object.keys(manifest.parameters).sort().join()===Object.keys(registered.parameters).sort().join(),'actual registered method');
 bad(()=>api.metaPlan(p,ids,false),'explicit confirmation');bad(()=>api.metaPlan(p,['1:1','1:1','1:2'],true),'duplicate selection');bad(()=>api.metaPlan(p,ids.slice(0,2),true),'minimum 3');bad(()=>api.metaPlan(p,['1:1','1:2','9:9'],true),'missing ID');
 const edit={type:'extract',id:'1:3',design:'trial',population:'test',outcome:'risk difference',effect:3,standardError:.5,reference:'Table 2'};
 bad(()=>api.metaPlan(api.append(p,edit),ids,true),'mixed outcome');
 bad(()=>api.metaPlan(api.append(p,{...edit,outcome:'log RR',standardError:1e-7}),ids,true),'variance floor');
 bad(()=>api.metaPlan(api.append(p,{...edit,outcome:'log RR',standardError:1e7}),ids,true),'variance ceiling');
 ok(bib.parseRIS(bib.exportRIS(source)).records.length===3,'RIS roundtrip');return count;
}
const registered=JSON.parse(readFileSync(new URL('./rhmath-lab-catalog.json',import.meta.url),'utf8')).find(x=>x.job.operation==='scipy_meta_paule_mandel').job;
console.log(JSON.stringify({metaAssertions:metaTests(globalThis.RHMathReview,globalThis.RHMathBibliography,registered)}));

// Complete screening export: retain pending, excluded and duplicate records and original reasons.
{
 const api=globalThis.RHMathReview,row=(title,doi='')=>({title,authors:['A'],year:2024,doi,journal:'J',url:''});
 let p=api.addSource(api.create('Q','C'),'DB','@query','2026-12-05',[row('A','10.1234/a'),row('B'),row('C'),row('D')]);p=api.addSource(p,'DB2','q2','2026-12-06',[row('duplicate','10.1234/a')]);
 const vote=(id,stage,reviewer,choice,reason='')=>({type:'vote',id,stage,reviewer,choice,reason});
 p=api.append(p,vote('1:1','title','A','include'));p=api.append(p,vote('1:1','title','B','exclude','wrong "topic", reason'));p=api.append(p,{type:'resolve',id:'1:1',stage:'title',choice:'include',reason:'checked'});p=api.append(p,vote('1:1','fulltext','A','exclude','=reason'));p=api.append(p,vote('1:1','fulltext','B','exclude','reason B'));p=api.append(p,{type:'duplicate',id:'1:3',canonical:'1:2',reason:'same record'});p=api.append(p,vote('1:4','title','A','include'));
 const csv=api.screeningCSV(p),lines=csv.trimEnd().split('\r\n');
 const checks=[lines.length===6,lines[0].includes('"titleResolutionReason"'),lines[1].includes('"wrong ""topic"", reason"'),lines[1].includes('"checked"'),lines[1].includes('"\'=reason"'),lines[1].includes('"\'@query"'),lines[3].includes('"1:2","same record","duplicate"'),lines[5].includes('"1:1","相同 DOI","duplicate"'),lines[4].includes('"pending","include"'),csv===api.screeningCSV(JSON.parse(JSON.stringify(p))),api.screeningCSV(api.create('Q','C')).trimEnd().split('\r\n').length===1];
 if(checks.some(x=>!x))throw Error('筛选审计导出失败: '+JSON.stringify(checks));console.log(JSON.stringify({screeningExportAssertions:checks.length}));
}

// Ordered event export retains superseded extraction data rather than silently overwriting history.
{
 const api=globalThis.RHMathReview,row=(title,doi='')=>({title,authors:['A'],year:2024,doi,journal:'J',url:''});
 let p=api.addSource(api.create('Q','C'),'DB','query','2026-12-05',[row('=risk','10.1234/a'),row('Duplicate','10.1234/a'),row('Manual')]);
 for(const stage of ['title','fulltext'])for(const reviewer of ['A','B'])p=api.append(p,{type:'vote',id:'1:1',stage,reviewer,choice:'include',reason:''});
 p=api.append(p,{type:'extract',id:'1:1',design:'RCT',population:'A',outcome:'=risk',effect:-1,standardError:.2,reference:'Table "1"'});
 p=api.append(p,{type:'extract',id:'1:1',design:'RCT',population:'A',outcome:'=risk',effect:-2,standardError:.3,reference:'Table 2'});
 p=api.append(p,{type:'duplicate',id:'1:3',canonical:'1:1',reason:'@manual'});
 const original=JSON.stringify(p),csv=api.eventCSV(p),lines=csv.trimEnd().split('\r\n');
 let rejected=false;try{api.eventCSV({...p,events:[...p.events,{type:'bad',id:'1:1'}]})}catch{rejected=true}
 const checks=[lines.length===8,lines[0].startsWith('"sequence","type","id"'),lines[1].startsWith('"1","vote","1:1"'),lines[5].includes('"-1","0.2","Table ""1"""'),lines[6].includes('"-2","0.3","Table 2"'),lines[7].includes('"\'@manual","1:1"'),lines[1].includes('"\'=risk"'),!lines.slice(1).some(x=>x.includes('"1:2"')),JSON.stringify(p)===original,csv===api.eventCSV(JSON.parse(original)),api.eventCSV(api.create('Q','C')).trimEnd().split('\r\n').length===1,rejected];
 if(checks.some(x=>!x))throw Error('逐次事件审计导出失败：'+JSON.stringify(checks));
 console.log(JSON.stringify({eventExportAssertions:checks.length}));
}

{
 const api=globalThis.RHMathReview;
 const candidate={title:'Collected title',sha256:'a'.repeat(64),authorCandidate:'PDF author',doiCandidate:'10.1234/real',yearCandidate:2025};
 const input={schema:'rhmath-pdf-literature-candidates/1',records:[candidate,{...candidate,title:'Different PDF',sha256:'b'.repeat(64)}]};
 const records=api.parsePdfCandidates(input);
 const p=api.addSource(api.create('Q','C'),'PDF','本机候选','2026-12-09',records);
 const q=api.addSource(p,'DB','q','2026-12-09',[{title:'Verified',authors:['A'],doi:'10.1234/real',year:2025,journal:'J',url:''}]);
 const rows=api.replay(q).rows;
 const checks=[rows.length===3,api.replay(q).counts.duplicates===0,rows[0].record.doi==='',rows[0].record.year===null,rows[0].record.authors.length===0,rows[0].record.pdfCandidate.sha256===candidate.sha256,rows[0].record.pdfCandidate.doiCandidate===candidate.doiCandidate,api.screeningCSV(q).includes(candidate.sha256),api.screeningCSV(q).includes('pdfDoiCandidate'),JSON.stringify(api.replay(q))===JSON.stringify(api.replay(JSON.parse(JSON.stringify(q))))];
 const rejects=[()=>api.parsePdfCandidates({...input,records:[candidate,candidate]}),()=>api.parsePdfCandidates({...input,records:[{...candidate,url:'private'}]}),()=>api.parsePdfCandidates({...input,records:[{...candidate,sha256:'bad'}]}),()=>api.addSource(p,'DB','q','2026-12-09',[{...records[0],doi:'10.1234/real'}])];
 for(const fn of rejects){let failed=false;try{fn()}catch{failed=true}checks.push(failed)}
 if(checks.some(x=>!x))throw Error('PDF 文献候选合同失败 '+JSON.stringify(checks));
 console.log(JSON.stringify({pdfLiteratureCandidateAssertions:checks.length}));
}
