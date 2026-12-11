// Offline comparison of two approval manifests; never a live database reconciliation.
import {createHash} from 'node:crypto';
import {planCatalogImport} from './catalog-import-plan.mjs';
const fields=Object.freeze(['subject','title','publishedAt','source','revision','sourceId','approvalRef']);
const digest=entries=>createHash('sha256').update(JSON.stringify(entries),'utf8').digest('hex');
export function compareCatalogReleases(previousManifest,nextManifest){
 const previous=planCatalogImport(previousManifest).entries,next=planCatalogImport(nextManifest).entries;
 const before=new Map(previous.map(e=>[e.id,e])),after=new Map(next.map(e=>[e.id,e]));
 const additions=[],changes=[],withdrawalCandidates=[],unchanged=[];
 for(const entry of next){
  const old=before.get(entry.id);
  if(!old){additions.push(entry);continue}
  const changedFields=fields.filter(k=>old[k]!==entry[k]);
  if(changedFields.length)changes.push({id:entry.id,changedFields,previous:old,next:entry,approvalRefReused:old.approvalRef===entry.approvalRef});
  else unchanged.push(entry.id);
 }
 for(const entry of previous)if(!after.has(entry.id))withdrawalCandidates.push(entry);
 return {schema:1,mode:'preview-only',baseline:'approval-manifest-not-live-database',previousDigest:digest(previous),nextDigest:digest(next),
  counts:{previous:previous.length,next:next.length,additions:additions.length,changes:changes.length,withdrawalCandidates:withdrawalCandidates.length,unchanged:unchanged.length},
  requiresReview:additions.length+changes.length+withdrawalCandidates.length>0,
  emptyReplacement:previous.length>0&&next.length===0,
  additions,changes,withdrawalCandidates,unchanged};
}
