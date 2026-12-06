// Visual observations are bounded evidence, never a certificate of content or mathematical correctness.
export function summarizeVisualEvidence(audit,visual,requested=false){
 const incomplete=()=>({manifest:{status:'not-completed'},reasons:requested||visual!=null?['visual-incomplete']:[]});
 if(!Number.isSafeInteger(audit?.totalPages)||audit.totalPages<1||!Number.isSafeInteger(audit.checkedPages)||audit.checkedPages<1||audit.checkedPages>audit.totalPages||visual?.totalPages!==audit.totalPages||!Array.isArray(visual.rows)||!visual.rows.length||visual.rows.length>audit.totalPages)return incomplete();
 const seen=new Set(),pages=[];
 for(const row of visual.rows){
  if(!Number.isSafeInteger(row?.page)||row.page<1||row.page>audit.totalPages||seen.has(row.page))return incomplete();
  seen.add(row.page);pages.push({page:row.page,status:['ok','review','uncertain'].includes(row.status)?row.status:'uncertain'});
 }
 const complete=pages.length===audit.totalPages,reasons=[];
 if(!complete)reasons.push('visual-sampled');
 if(pages.some(row=>row.status!=='ok'))reasons.push('visual-review');
 return {manifest:{status:'sampled',coverage:complete?'complete':'partial',totalPages:audit.totalPages,checkedPages:pages.length,pages},reasons};
}
