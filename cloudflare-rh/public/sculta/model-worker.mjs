import {loadSculta} from './vendor/edge.mjs';
import {build} from './model-core.mjs';
self.onmessage=async({data})=>{
 let phase='engine';
 try{
  const engine=await loadSculta(fetch(new URL('./vendor/sculta.wasm',import.meta.url)),{fresh:true});
  if(data.mode==='spec'){self.postMessage({ok:true,spec:engine.spec({dialect:'pipe'})});return}
  phase='model';const result=build(engine,data);
  if(result.bytes)self.postMessage({ok:true,...result},[result.bytes.buffer]);else self.postMessage({ok:true,...result});
 }catch(error){self.postMessage({ok:false,kind:phase,error:String(error?.message||error).slice(0,4000)})}
};
