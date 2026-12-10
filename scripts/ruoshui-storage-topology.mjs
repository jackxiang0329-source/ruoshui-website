// Offline preflight for a proposed deployment. No bindings are created or modified.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HD=/^[0-9a-f]{32}$/i;
const BUCKET=/^[a-z0-9](?:[a-z0-9-]{1,61})[a-z0-9]$/;
function fail(){throw Error('Invalid or overlapping storage topology')}
export function validateStorageTopology({production,preview}={}){
 const used=new Set();
 function check(config){
  if(!config||!['disabled','d1','postgres'].includes(config.catalogBackend))fail();
  const required=[['researchDb','d1',UUID],['accountDb','d1',UUID],['privateBucket','r2',BUCKET]];
  if(config.catalogBackend==='d1')required.push(['catalogDb','d1',UUID]);
  if(config.catalogBackend==='postgres')required.push(['catalogHyperdrive','hyperdrive',HD]);
  if(config.catalogBackend!=='d1'&&config.catalogDb!=null||config.catalogBackend!=='postgres'&&config.catalogHyperdrive!=null)fail();
  for(const [field,kind,pattern] of required){
   const value=config[field];if(typeof value!=='string'||!pattern.test(value))fail();
   const key=kind+':'+value.toLowerCase();if(used.has(key))fail();used.add(key);
  }
  return {catalogBackend:config.catalogBackend,resourceCount:required.length};
 }
 return {ok:true,production:check(production),preview:check(preview),scope:'Proposed resource identifiers only; not live binding or upstream database verification.'};
}
