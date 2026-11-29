// Shared reader; independent stored ZIP writer with advanced project limits.
import {pathOf,validate,LIMIT} from "./policy.mjs";
import {zipCrc32,inspectArchive,extractArchive} from "./zip-reader.mjs";
export const crc32=zipCrc32;
const MAX_ARCHIVE=LIMIT+2*1024*1024;
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const enc=new TextEncoder();
function checked(bytes){return inspectArchive(bytes,{maxArchive:MAX_ARCHIVE,maxBytes:LIMIT,maxFiles:512,pathOf})}
export function inspectZip(bytes){return checked(bytes).map(({name,size,...rest})=>({path:name,length:size,...rest}))}
export async function unpackZip(bytes){return (await extractArchive(checked(bytes))).map(([path,content])=>({path,content}))}
export function packZip(files,main){
 validate(files,main);const rows=files.map(f=>({name:enc.encode(pathOf(f.path)),content:f.content,crc:crc32(f.content)}));
 let size=22;for(const r of rows)size+=76+2*r.name.length+r.content.length;
 if(size>MAX_ARCHIVE)throw Error("ZIP 超过上限");
 const bytes=new Uint8Array(size),d=dv(bytes);let p=0;
 for(const r of rows){r.offset=p;d.setUint32(p,0x04034b50,true);d.setUint16(p+4,20,true);d.setUint16(p+6,0x800,true);d.setUint16(p+12,0x21,true);d.setUint32(p+14,r.crc,true);d.setUint32(p+18,r.content.length,true);d.setUint32(p+22,r.content.length,true);d.setUint16(p+26,r.name.length,true);bytes.set(r.name,p+30);bytes.set(r.content,p+30+r.name.length);p+=30+r.name.length+r.content.length}
 const start=p;
 for(const r of rows){d.setUint32(p,0x02014b50,true);d.setUint16(p+4,20,true);d.setUint16(p+6,20,true);d.setUint16(p+8,0x800,true);d.setUint16(p+14,0x21,true);d.setUint32(p+16,r.crc,true);d.setUint32(p+20,r.content.length,true);d.setUint32(p+24,r.content.length,true);d.setUint16(p+28,r.name.length,true);d.setUint32(p+42,r.offset,true);bytes.set(r.name,p+46);p+=46+r.name.length}
 d.setUint32(p,0x06054b50,true);d.setUint16(p+8,rows.length,true);d.setUint16(p+10,rows.length,true);d.setUint32(p+12,p-start,true);d.setUint32(p+16,start,true);
 return bytes;
}
