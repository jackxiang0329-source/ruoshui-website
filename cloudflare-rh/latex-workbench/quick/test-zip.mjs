import assert from "node:assert/strict";
import {deflateRawSync} from "node:zlib";
import {inspectArchive,extractArchive} from "./zip-reader.mjs";
import {pathOf} from "./policy.mjs";
import {packZip,unpackZip,inspectZip,crc32} from "./zip.mjs";
const enc=new TextEncoder(),d=new TextDecoder(),rows=[{path:"main.tex",content:enc.encode("\\input{sections/证明}")},{path:"sections/证明.tex",content:enc.encode("中文")},{path:"figures/a.png",content:new Uint8Array([0,255,128,1])}];
const packed=packZip(rows,"main.tex"),out=await unpackZip(packed);assert.deepEqual(out,rows);assert.equal(crc32(enc.encode("123456789")),0xcbf43926);assert.equal(inspectZip(packed).length,3);
assert.throws(()=>packZip([{path:"../main.tex",content:rows[0].content}],"../main.tex"));
assert.throws(()=>inspectZip(packed.subarray(0,packed.length-1)));
const broken=packed.slice();broken[30+8]^=1;await assert.rejects(unpackZip(broken),/CRC/);
assert.equal(d.decode(out[1].content),"中文");
console.log("ZIP stored round-trip, Unicode, binary, CRC, traversal, truncation passed");


// Construct a real deflate ZIP with optional data descriptor; test malformed metadata independently.
function fixture({name='main.tex',content=enc.encode('中文数学'),descriptor=true,signature=true,method=8,unixType=0x8000,declaredSize=content.length,declaredCrc=crc32(content)}={}){
 const n=enc.encode(name),data=method===8?new Uint8Array(deflateRawSync(content)):content,flags=0x800|(descriptor?8:0),dd=descriptor?(signature?16:12):0;
 const start=30+n.length+data.length+dd,end=start+46+n.length,bytes=new Uint8Array(end+22),v=new DataView(bytes.buffer),u16=(o,x)=>v.setUint16(o,x,true),u32=(o,x)=>v.setUint32(o,x,true);
 u32(0,0x04034b50);u16(4,20);u16(6,flags);u16(8,method);u16(26,n.length);
 if(!descriptor){u32(14,declaredCrc);u32(18,data.length);u32(22,declaredSize)}
 bytes.set(n,30);bytes.set(data,30+n.length);
 if(descriptor){let p=30+n.length+data.length;if(signature){u32(p,0x08074b50);p+=4}u32(p,declaredCrc);u32(p+4,data.length);u32(p+8,declaredSize)}
 u32(start,0x02014b50);u16(start+4,0x314);u16(start+6,20);u16(start+8,flags);u16(start+10,method);u32(start+16,declaredCrc);u32(start+20,data.length);u32(start+24,declaredSize);u16(start+28,n.length);u32(start+38,unixType<<16);bytes.set(n,start+46);
 u32(end,0x06054b50);u16(end+8,1);u16(end+10,1);u32(end+12,end-start);u32(end+16,start);
 return bytes;
}
const payload=enc.encode('中文数学\n\\input{chapters/proof}');
for(const [descriptor,signature] of [[true,true],[true,false],[false,false]]){
 const input=fixture({content:payload,descriptor,signature});
 assert.deepEqual((await unpackZip(input))[0].content,payload);
 assert.deepEqual((await extractArchive(inspectArchive(input,{maxArchive:22*1024*1024,maxBytes:21*1024*1024,maxFiles:101,pathOf})))[0][1],payload);
}
const badDescriptor=fixture();const bv=new DataView(badDescriptor.buffer),start=bv.getUint32(badDescriptor.length-6,true);badDescriptor[start-1]^=1;
assert.throws(()=>inspectZip(badDescriptor));
for(const unixType of [0xa000,0x2000,0x6000,0x1000])assert.throws(()=>inspectZip(fixture({unixType})));
assert.throws(()=>inspectZip(fixture({name:'../main.tex'})));
assert.throws(()=>inspectZip(fixture({name:'main.tex',unixType:0x4000})));
await assert.rejects(unpackZip(fixture({content:new Uint8Array(8192).fill(65),declaredSize:1})),/实际解压长度超限/);
await assert.rejects(unpackZip(fixture({content:payload,declaredCrc:0})),/CRC/);
assert.throws(()=>inspectArchive(fixture({content:payload}),{maxArchive:10000,maxBytes:1,maxFiles:101,pathOf}),/超限/);
console.log('Shared ZIP reader: real deflate, signed/unsigned descriptors, special types, traversal, size and CRC passed.');
