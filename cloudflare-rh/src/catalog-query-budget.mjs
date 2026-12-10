// Synchronous admission only; no shared database handles or promises across requests.
export function createCatalogAdmission(maxInFlight=8){
 if(!Number.isInteger(maxInFlight)||maxInFlight<1||maxInFlight>64)throw Error('Invalid query admission');
 let active=0;
 return function acquire(){
  if(active>=maxInFlight)throw Error('Query budget exhausted');
  active++;
  let released=false;
  return ()=>{if(!released){released=true;active--}};
 };
}
// Per-store wait and concurrency budget; does not cancel database work.
export function createCatalogQueryBudget({timeoutMs=4000,maxInFlight=8,admit}={}){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>10000||!Number.isInteger(maxInFlight)||maxInFlight<1||maxInFlight>64||admit!==undefined&&typeof admit!=='function')throw Error('Invalid query budget');
 let active=0;
 return async function run(task){
  if(active>=maxInFlight)throw Error('Query budget exhausted');
  const release=admit?.();
  active++;
  let timer;
  const work=Promise.resolve().then(task).finally(()=>{active--;release?.()});
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Query deadline exceeded')),timeoutMs)});
  try{return await Promise.race([work,deadline])}finally{clearTimeout(timer)}
 };
}
