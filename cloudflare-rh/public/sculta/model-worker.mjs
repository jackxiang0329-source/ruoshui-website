import {loadSculta} from './vendor/edge.mjs';
import {build} from './model-core.mjs';
self.onmessage=async({data})=>{
 try{
  const engine=await loadSculta(fetch(new URL('./vendor/sculta.wasm',import.meta.url)),{fresh:true});
  if(data.mode==='spec'){self.postMessage({ok:true,spec:engine.spec({dialect:'pipe'})});return}
  const result=build(engine,data);
  self.postMessage({ok:true,...result},[result.bytes.buffer]);
 }catch(error){self.postMessage({ok:false,error:String(error?.message||error).slice(0,4000)})}
};
