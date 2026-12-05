import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({Uint8Array,DataView});vm.runInContext(readFileSync(new URL('./rhmath-exchange.js',import.meta.url),'utf8'),ctx);
function exercise(a,assert){
 const bytes=s=>Uint8Array.from([...s].map(c=>c.charCodeAt(0))),eq=(x,y)=>assert(JSON.stringify(x)===JSON.stringify(y)),bad=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)};
 eq(a.parseText("x.csv",'a,b,c\r\n1,2,"x,y"\r\n3,4,"x""y"\r\n').options[1].value,[1,3]);eq(a.parseText("x.tsv","a\tb\n1\t2").options.at(-1).value,[[1,2]]);bad(()=>a.parseText("x.csv","a,b\n1"));bad(()=>a.parseText("x.csv",'a\n"x'));eq(a.parseText("x.json","[[1,2],[3,4]]").detail.shape,[2,2]);bad(()=>a.parseText("x.json","[[1],[2,3]]"));bad(()=>a.parseText("x.json","[1e999]"));eq(a.parseText("x.fa",">one\nAC\nGT\n>two\nTT").options[0].value,"ACGT");bad(()=>a.parseText("x.fa","ACGT"));eq(a.parseText("x.xyz","2\nangstrom\nC 0 0 0\nH 1 0 0").options[0].value,[[0,0,0],[1,0,0]]);bad(()=>a.parseText("x.xyz","3\ncomment\nC 0 0 0"));
 eq(a.parseBinary("x.pgm",bytes("P2\n#comment\n2 2\n255\n0 1 2 255\n")).options[0].value,[[0,1],[2,255]]);const h=bytes("P5\n2 1\n65535\n"),b=new Uint8Array(h.length+4);b.set(h);b.set([0,1,255,255],h.length);eq(a.parseBinary("a.pgm",b).options[0].value,[[1,65535]]);bad(()=>a.parseBinary("a.pgm",bytes("P5\n2 1\n255\nx")));
 function npy(type,s,vals){const h=bytes(`{'descr': '${type}', 'fortran_order': False, 'shape': (${s.join(",")}${s.length===1?",":""}), } \n`),b=new Uint8Array(10+h.length+vals.length*4),d=new DataView(b.buffer);b.set([147,78,85,77,80,89,1,0]);d.setUint16(8,h.length,true);b.set(h,10);vals.forEach((v,i)=>d.setFloat32(10+h.length+i*4,v,type[0]!==">"));return b}
 eq(a.parseBinary("a.npy",npy("<f4",[2,2],[1,2,3,4])).options[0].value,[[1,2],[3,4]]);eq(a.parseBinary("a.npy",npy(">f4",[2],[1,2])).options[0].value,[1,2]);bad(()=>a.parseBinary("a.npy",npy("|O8",[2],[1,2])));bad(()=>a.parseBinary("a.npy",npy("<f4",[2],[1,Infinity])));bad(()=>a.parseBinary("a.npy",npy("<f4",[2],[1,2]).slice(0,-1)));
 const w=new Uint8Array(48),d=new DataView(w.buffer);w.set(bytes("RIFF"),0);d.setUint32(4,40,true);w.set(bytes("WAVEfmt "),8);d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,8000,true);d.setUint32(28,16000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);w.set(bytes("data"),36);d.setUint32(40,4,true);d.setInt16(44,-32768,true);d.setInt16(46,16384,true);
 const r=a.parseBinary("a.wav",w);eq(r.options[0].value,[-1,.5]);eq(r.options[1].value,8000);bad(()=>a.parseBinary("a.wav",w.slice(0,-1)));assert(a.fits([1],[2])&&!a.fits([1],[[2]])&&!a.fits([1],["a"]));eq(a.toCSV([[1,2],[3,4]]),"1,2\n3,4\n")
}
test('科研文件格式解析及错误拒绝',()=>exercise(ctx.RHMathExchange,v=>assert.ok(v)));

test('CIF 原始文本保留多行并限制预检预算',()=>{
 const a=ctx.RHMathExchange,cif="data_test\n_cell_length_a 5\n";
 assert.equal(a.parseText("crystal.cif",cif).options[0].value,cif);
 assert.equal(a.parseText("crystal.cif","\uFEFF"+cif).options[0].value,cif);
 for(const bad of ["","not a CIF","data_test\n"+"x".repeat(100000)])assert.throws(()=>a.parseText("crystal.cif",bad));
});

test('带源文件指纹的科研窗口直接导入',()=>{
 const v={schema:"rhmath-scientific-window/1",shape:[2,2],sourceShape:[10000,10000],ranges:[[4,8,2],[5,9,2]],data:[[0,2],[8,10]],selector:"a",sourceSha256:"a".repeat(64)},a=ctx.RHMathExchange;
 const parsed=a.parseText("a.json",JSON.stringify(v));assert.equal(JSON.stringify(parsed.options[0].value),JSON.stringify(v.data));assert.equal(JSON.stringify(parsed.detail.sourceShape),JSON.stringify(v.sourceShape));assert.equal(JSON.stringify(parsed.detail.ranges),JSON.stringify(v.ranges));
 for(const bad of [{...v,shape:[2,3]},{...v,ranges:[[4,8,0],[5,9,2]]},{...v,sourceSha256:"bad"}])assert.throws(()=>a.parseText("a.json",JSON.stringify(bad)));
});
