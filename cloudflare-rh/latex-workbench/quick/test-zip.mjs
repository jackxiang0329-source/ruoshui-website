import assert from "node:assert/strict";
import {packZip,unpackZip,inspectZip,crc32} from "./zip.mjs";
const enc=new TextEncoder(),d=new TextDecoder(),rows=[{path:"main.tex",content:enc.encode("\\input{sections/证明}")},{path:"sections/证明.tex",content:enc.encode("中文")},{path:"figures/a.png",content:new Uint8Array([0,255,128,1])}];
const packed=packZip(rows,"main.tex"),out=await unpackZip(packed);assert.deepEqual(out,rows);assert.equal(crc32(enc.encode("123456789")),0xcbf43926);assert.equal(inspectZip(packed).length,3);
assert.throws(()=>packZip([{path:"../main.tex",content:rows[0].content}],"../main.tex"));
assert.throws(()=>inspectZip(packed.subarray(0,packed.length-1)));
const broken=packed.slice();broken[30+8]^=1;await assert.rejects(unpackZip(broken),/CRC/);
assert.equal(d.decode(out[1].content),"中文");
console.log("ZIP stored round-trip, Unicode, binary, CRC, traversal, truncation passed");
