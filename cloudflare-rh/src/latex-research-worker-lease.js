// Keep at most one idle worker. Failed, cancelled and timed-out workers are never reused.
export function createResearchWorkerLease(factory,{idleMs=15000,schedule=setTimeout,unschedule=clearTimeout}={}){
 if(typeof factory!=="function"||!Number.isFinite(idleMs)||idleMs<0||idleMs>60000)throw Error("invalid worker lease");
 let idle=null,timer=null;
 const stopTimer=()=>{if(timer!==null){unschedule(timer);timer=null}};
 const discard=w=>{if(!w)return;if(idle===w){idle=null;stopTimer()}w.onmessage=w.onerror=w.onmessageerror=null;w.terminate()};
 const close=()=>{const w=idle;idle=null;stopTimer();discard(w)};
 function acquire(){const w=idle;idle=null;stopTimer();if(w){w.onmessage=w.onerror=w.onmessageerror=null;return w}return factory()}
 function release(w){if(!w)return;close();w.onmessage=null;idle=w;
  w.onerror=w.onmessageerror=()=>{if(idle===w)discard(w)};
  if(idleMs===0){discard(w);return}
  timer=schedule(()=>{if(idle===w)discard(w)},idleMs);
 }
 return Object.freeze({acquire,release,discard,close});
}
