'use strict';
// Preserve Python JSON number spellings and integers beyond JavaScript's safe range.
// Parsed objects are for metadata previews only, never for exporting or re-submitting signed content.
function createArchiveWire(){
 function wrap(action,raw){
  const field=action==='import'?'artifact':['bundle-preview','bundle-import'].includes(action)?'bundle':null;
  if(!field||typeof raw!=='string'||raw.length>(field==='artifact'?5000000:12000000))throw Error('invalid archive transfer');
  const parsed=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('archive must be a JSON object');
  return '{"action":'+JSON.stringify(action)+',"'+field+'":'+raw+'}';
 }
 return Object.freeze({wrap});
}
Object.defineProperty(globalThis,'RHMathArchiveWire',{value:createArchiveWire(),writable:false,configurable:false});
