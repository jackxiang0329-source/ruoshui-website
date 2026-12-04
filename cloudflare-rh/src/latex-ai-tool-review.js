// Unified review reasons: a successful tool call is not proof of numerical consistency.
export function toolReviewReasons(tools){
 const reasons=[];
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 if(tools?.planning==='invalid')reasons.push('tool-planning-invalid');
 if(positive(tools?.failed))reasons.push('tool-failed');
 if(positive(tools?.unresolved))reasons.push('tool-unresolved');
 if(positive(tools?.numericInconsistent))reasons.push('numeric-inconsistent');
 if(positive(tools?.numericNotChecked))reasons.push('numeric-not-checked');
 return reasons;
}
