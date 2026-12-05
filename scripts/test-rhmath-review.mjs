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
