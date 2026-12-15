import assert from 'node:assert/strict';
import {TOOLS,execute} from '../cloudflare-rh/public/toolbox/toolbox-core.js';
assert.equal(new Set(TOOLS.map(t=>t.id)).size,TOOLS.length);
import {filterToolDirectory,toolDirectoryHref,resolveToolDirectoryEntry} from '../cloudflare-rh/public/toolbox/toolbox-navigation.js';
const navFixture=[{id:'json-format',title:'JSON 格式化',category:'develop'},{id:'pdf-audit',title:'PDF 审计',category:'private'},{id:'bad/id',title:'JSON',category:'develop'}];
assert.deepEqual(filterToolDirectory(navFixture,'ＪＳＯＮ 开发','',{develop:'开发'}).map(t=>t.id),['json-format']);
assert.deepEqual(filterToolDirectory(navFixture,'格式化 JSON','private').map(t=>t.id),[]);
assert.deepEqual(filterToolDirectory(navFixture,'','').map(t=>t.id),['json-format','pdf-audit']);
assert.equal(toolDirectoryHref('json-format'),'/toolbox/?tool=json-format');
assert.throws(()=>toolDirectoryHref('x&password=secret'));
assert.equal(resolveToolDirectoryEntry(navFixture,'?tool=json-format&password=secret'),navFixture[0]);
assert.equal(resolveToolDirectoryEntry(navFixture,'?tool=json-format&tool=pdf-audit'),null);
assert.equal(resolveToolDirectoryEntry(navFixture,'?tool=unknown'),null);
assert.equal(resolveToolDirectoryEntry(navFixture,'?tool=bad%2Fid'),null);
const tests=[
 ['calculator',['sqrt(9)+2^3'],'11'],['calculator',['-2^2'],'-4'],['calculator',['2^3^2'],'512'],
 ['md5',[''],'d41d8cd98f00b204e9800998ecf8427e'],['md5',['abc'],'900150983cd24fb0d6963f7d28e17f72'],['md5',['message digest'],'f96b697d7cb7938d525a2f31aaf161d0'],
 ['aes-decrypt',['{"v":1,"salt":"AAECAwQFBgcICQoLDA0ODw==","iv":"AAECAwQFBgcICQoL","ciphertext":"uvB0Ls9SKRRsApyMRRmmhLCnb3uAi7Qqn4+9Fv6p"}','example-passphrase'],'RHMath fixture'],
 ['dedupe-advanced',['a\n\nb\n\na','paragraph'],'a\n\nb'],['hello-world',['python'],'print("Hello, World!")'],
 ['rmb-uppercase',['10001.05'],'壹万零壹元零伍分'],['rmb-uppercase',['0'],'零元整'],['rmb-uppercase',['100000001'],'壹亿零壹元整'],['weekday',['2024-02-29'],'星期四'],
 ['temperature',['32','F','C'],'0'],['length',['1','mi','m'],'1609.344'],['bytes',['1','GiB','MiB'],'1024'],
 ['radix',['FF','16','2'],'11111111'],['timestamp',['0','s'],'1970-01-01T00:00:00.000Z'],
 ['date-diff',['2024-02-28','2024-03-01'],'2'],['date-add',['2024-02-28','1'],'2024-02-29'],
 ['dedupe',['a\nb\na'],'a\nb'],['base64-encode',['你好'],'5L2g5aW9'],['base64-decode',['5L2g5aW9'],'你好'],
 ['url-encode',['你好'],'%E4%BD%A0%E5%A5%BD'],['url-decode',['%E4%BD%A0%E5%A5%BD'],'你好'],
 ['unicode-decode',['\\u4e2d\\u6587'],'中文'],['unicode-encode',['😀'],'\\ud83d\\ude00'],
 ['sha256',['abc'],'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
 ['choose',['唯一'],'唯一']
];
for(const [id,args,expected] of tests)assert.equal(await execute(id,args),expected,id);
assert.equal(JSON.parse(await execute('mortgage',['1200','12','0'])).monthly,100);
assert.equal(JSON.parse(await execute('mortgage-principal',['1200','12','12'])).interest,78);
assert.equal(JSON.parse(await execute('social-contribution',['10000','10000','15','25'])).personal,1500);
assert.equal(JSON.parse(await execute('partition-plan',['500','100,200'])).remainingGiB,200);
await assert.rejects(execute('partition-plan',['100','90,20']));
assert.deepEqual(JSON.parse(await execute('json-diff',['{"a":1}','{"a":2}'])),[{op:'replace',path:'/a',value:2}]);
for(const [id,args] of [['radix',['2','2','10']],['temperature',['-1','K','C']],['date-diff',['2024-02-30','2024-03-01']],['json-format',['{']],['password',['1']]])await assert.rejects(execute(id,args));
assert.deepEqual(JSON.parse(await execute('text-diff',['a\nb','a\nc\nb'])).map(x=>x.type),['equal','insert','equal']);
assert.equal(JSON.parse(await execute('color-inverse',['120','100','50','hsl'])).hex,'#00FF00');
assert.equal(JSON.parse(await execute('ua',['Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0 Edg/130.0.0.0'])).browser,'Edge');
assert.deepEqual(JSON.parse(await execute('blood-type',['AB','O'])).possible,['A','B']);
assert.ok(JSON.parse(await execute('password-check',['123456'])).issues.length);
const cipher=await execute('aes-encrypt',['中文😀','long-passphrase-123']);
assert.equal(await execute('aes-decrypt',[cipher,'long-passphrase-123']),'中文😀');
await assert.rejects(execute('aes-decrypt',[cipher,'incorrect-passphrase']));
await assert.rejects(execute('calculator',['1/0']));
await assert.rejects(execute('calculator',['constructor(1)']));
await assert.rejects(execute('calculator',['2+']));
const pw=await execute('password-config',['32','upper,lower,digits,symbols']);
assert.equal(pw.length,32);for(const pattern of [/[A-Z]/,/[a-z]/,/[0-9]/,/[^A-Za-z0-9]/])assert.match(pw,pattern);
for(const t of TOOLS)assert.ok((await execute(t.id,t.inputs.map(f=>f.value))).length,t.id);
assert.match(await execute('password',['32']),/^[A-Za-z0-9!@#$%^&*_\-=+]{32}$/);
assert.match(await execute('uuid',['1']),/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
console.log(TOOLS.length+' local tools: defaults executed, reference and rejection checks passed');

import {qrMatrix,gifBytes} from '../cloudflare-rh/public/toolbox/toolbox-media.js';
// 独立 Python qrcode byte-mode L mask 0 参考矩阵 FNV-1a。
for(const [n,expected] of [[5,1303389595],[18,3472056593],[33,1922460487],[54,3356887661],[79,2135897611],[106,3529649321]]){let h=2166136261;for(const row of qrMatrix('A'.repeat(n)))for(const v of row)h=Math.imul(h^v,16777619)>>>0;assert.equal(h,expected,'QR reference '+n)}
assert.throws(()=>qrMatrix('A'.repeat(107)));assert.throws(()=>qrMatrix(''));assert.equal(qrMatrix('中文').length,21);
const gif=gifBytes(2,1,[Uint8Array.of(255,0,0,255,0,255,0,255)],10,0);assert.equal(new TextDecoder().decode(gif.slice(0,6)),'GIF89a');assert.equal(gif.at(-1),59);assert.throws(()=>gifBytes(2,1,[new Uint8Array(4)],10,0));

import {ELEMENTS,findElements,parseOutline} from '../cloudflare-rh/public/toolbox/toolbox-education.js';
assert.equal(ELEMENTS.length,118);
assert.deepEqual(ELEMENTS.map(e=>e.z),Array.from({length:118},(_,i)=>i+1));
assert.equal(new Set(ELEMENTS.map(e=>e.symbol)).size,118);
assert.deepEqual(findElements('Fe')[0],{z:26,symbol:'Fe',name:'铁',period:4,group:8,tableRow:4,tableColumn:8});
assert.equal(findElements('118')[0].symbol,'Og');
assert.equal(findElements('铀')[0].z,92);
assert.equal(findElements('')[0].symbol,'H');
assert.equal(findElements('xyz').length,0);

{
 const get=q=>findElements(q).map(e=>e.z);
 assert.deepEqual(get('周期2'),[3,4,5,6,7,8,9,10]);
 assert.deepEqual(get('group:18'),[2,10,18,36,54,86,118]);
 assert.deepEqual(get('周期4,族8'),[26]);
 assert.deepEqual(get('２６'),[26]);
 assert.deepEqual(get('57–71'),Array.from({length:15},(_,i)=>57+i));
 assert.deepEqual(get('镧系'),Array.from({length:15},(_,i)=>57+i));
 assert.deepEqual(get('actinides'),Array.from({length:15},(_,i)=>89+i));
 assert.deepEqual(get('镧系,族3'),[]);
 assert.deepEqual(get('period 7, 89-92'),[89,90,91,92]);
 assert.deepEqual(get('Fe,period4'),[26]);
 assert.deepEqual(get('xyz'),[]);
 assert.deepEqual(get(''),Array.from({length:118},(_,i)=>i+1));
 for(const q of ['周期8','group0','group19','118-1','0-4','1-119','周期2,period3','Fe,unknown','Fe,','Fe,,族8','1,2','1'.repeat(161)])assert.throws(()=>get(q));
 console.log('周期表组合筛选24项回归通过');
}

assert.equal(new Set(ELEMENTS.map(e=>e.tableRow+','+e.tableColumn)).size,118);
for(const e of ELEMENTS.filter(e=>e.tableRow>=8))assert.equal(e.group,null);
const tree=parseOutline('root\n  child\n    leaf\n  sibling');
assert.equal(tree[0].children.length,2);assert.equal(tree[2].parent,tree[1]);
for(const bad of ['a\nb','a\n   b','a\n    b','  a','a\n\tb'])assert.throws(()=>parseOutline(bad));
console.log('Education dataset and tree structure regression passed.');

import {removeEdgeBackground,medianPixels,oilPixels,quadTransform} from '../cloudflare-rh/public/toolbox/toolbox-image.js';
const mask=new Uint8ClampedArray(5*5*4).fill(255);
for(let y=1;y<=3;y++)for(let x=1;x<=3;x++)if(x!==2||y!==2){const i=(y*5+x)*4;mask[i]=mask[i+1]=mask[i+2]=0}
assert.equal(removeEdgeBackground(mask,5,5,'#FFFFFF',0),16);
assert.equal(mask[3],0);assert.equal(mask[(2*5+2)*4+3],255);assert.equal(mask[(1*5+1)*4+3],255);
const noisy=new Uint8ClampedArray(3*3*4).fill(255);noisy[16]=noisy[17]=noisy[18]=0;
assert.deepEqual(Array.from(medianPixels(noisy,3,3,1).slice(16,20)),[255,255,255,255]);
assert.deepEqual(Array.from(oilPixels(noisy,3,3,1,16).slice(16,20)),[255,255,255,255]);
const quad=[[2,3],[20,1],[17,22],[1,18]],map=quadTransform(quad);
for(const [i,uv] of [[0,[0,0]],[1,[1,0]],[2,[1,1]],[3,[0,1]]])assert.ok(map(...uv).every((v,k)=>Math.abs(v-quad[i][k])<1e-8));
assert.throws(()=>quadTransform([[0,0],[1,1],[1,0],[0,1]]));
assert.deepEqual(quadTransform([[0,0],[4,0],[4,4],[0,4]])(.5,.5),[2,2]);
console.log('Advanced image pixel reference and perspective geometry tests passed.');

assert.equal(JSON.parse(await execute('food-energy',['米饭,150,116\n牛奶,200,60','kcal'])).totalKcal,294);
assert.equal(JSON.parse(await execute('food-energy',['样品,100,418.4','kJ'])).totalKcal,100);
await assert.rejects(execute('food-energy',['食物,-1,100','kcal']));
assert.equal(JSON.parse(await execute('contract-diff',['甲\n乙','甲\n丙'])).changes.length,2);
for(const id of ['project-name','english-name','nickname']){
 const rows=(await execute(id,['30'])).split('\n').slice(0,-1);assert.equal(rows.length,30);assert.equal(new Set(rows).size,30);await assert.rejects(execute(id,['31']));
}
assert.match(await execute('face-text',['你好','happy']),/你好/);
console.log('Life utility calculation, name uniqueness and text diff checks passed.');

import {fileKind,apkDirectory,auditFile,normalizeExpectedSha256,compareFileSha256} from '../cloudflare-rh/public/toolbox/toolbox-file-audit.js';
// Independent stored ZIP fixture, with CRC32, no npm dependency in toolbox-core CI.
function zipSync(entries){
 const chunks=[],central=[];let offset=0;
 const crc32=b=>{let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0};
 for(const [name,data] of Object.entries(entries)){
  const n=new TextEncoder().encode(name),crc=crc32(data),local=new Uint8Array(30+n.length+data.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);local.set(n,30);local.set(data,30+n.length);
  const cd=new Uint8Array(46+n.length),d=new DataView(cd.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint32(16,crc,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);cd.set(n,46);
  chunks.push(local);central.push(cd);offset+=local.length;
 }
 const size=central.reduce((n,b)=>n+b.length,0),end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,central.length,true);e.setUint16(10,central.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);
 const result=new Uint8Array(offset+size+22);let p=0;for(const b of [...chunks,...central,end]){result.set(b,p);p+=b.length}return result;
}
assert.equal(fileKind(new TextEncoder().encode('%PDF-1.7')),'PDF');
assert.equal(fileKind(Uint8Array.of(137,80,78,71,13,10,26,10)),'PNG');
assert.equal(fileKind(new Uint8Array(10)),'unknown');
const apkFixture=zipSync({'AndroidManifest.xml':new Uint8Array([1,2]),'classes.dex':new Uint8Array([3,4]),'lib/arm64-v8a/libdemo.so':new Uint8Array([5]),'META-INF/DEMO.RSA':new Uint8Array([6])});
const apkReport=apkDirectory(apkFixture);assert.equal(apkReport.entries,4);assert.equal(apkReport.dexEntries,1);assert.equal(apkReport.nativeLibraries,1);assert.equal(apkReport.v1SignatureFilePresent,true);assert.equal(apkReport.apkSigningBlockEnvelopePresent,false);
assert.throws(()=>apkDirectory(zipSync({'not-apk.txt':Uint8Array.of(1)})));
assert.throws(()=>apkDirectory(zipSync({'AndroidManifest.xml':Uint8Array.of(1),'../bad':Uint8Array.of(1)})));
assert.throws(()=>apkDirectory(apkFixture.slice(0,-1)));
console.log('File header and APK directory structural regression passed.');

const expectedHash='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
assert.equal(compareFileSha256(expectedHash).checksumStatus,'not-provided');
assert.equal(compareFileSha256(expectedHash,expectedHash).checksumStatus,'matched');
assert.equal(compareFileSha256(expectedHash,' '+expectedHash.toUpperCase()+'\n').checksumStatus,'matched');
assert.equal(compareFileSha256(expectedHash,'0'.repeat(64)).checksumStatus,'mismatch');
assert.equal(compareFileSha256(expectedHash,'').expectedSha256,null);
assert.equal(compareFileSha256(expectedHash,expectedHash.toUpperCase()).expectedSha256,expectedHash);
for(const x of ['bad',expectedHash+'  filename',expectedHash.slice(1),expectedHash+'0','g'.repeat(64),null,42,' '.repeat(257)])assert.throws(()=>normalizeExpectedSha256(x));
assert.throws(()=>compareFileSha256('bad',expectedHash));
const audited=JSON.parse(await auditFile('file-audit',new File(['abc'],'renamed.txt'),expectedHash));
assert.equal(audited.sha256,expectedHash);
assert.equal(audited.checksumStatus,'matched');
assert.equal(audited.size,3);
assert.equal(JSON.parse(await auditFile('file-audit',new File(['abc'],'different.txt'),'0'.repeat(64))).checksumStatus,'mismatch');
assert.equal(JSON.parse(await auditFile('file-audit',new File(['abc'],'a.txt'))).checksumStatus,'not-provided');
await assert.rejects(auditFile('file-audit',new File(['abc'],'a.txt'),'bad'),/64位/);
await assert.rejects(auditFile('file-audit',new File([],'empty.txt')),/非空/);
await assert.rejects(auditFile('invalid',new File(['abc'],'a.txt')),/未知/);
const apkAudit=JSON.parse(await auditFile('apk-audit',new File([apkFixture],'test.apk')));
assert.equal(apkAudit.entries,4);
assert.equal(JSON.parse(await auditFile('apk-audit',new File([apkFixture],'test.apk'),apkAudit.sha256)).checksumStatus,'matched');
console.log('文件与APK预期 SHA-256 核验回归通过。');


import {gridBounds} from '../cloudflare-rh/public/toolbox/toolbox-local-ocr.js';
assert.deepEqual(gridBounds('0,20,60,100'),[0,20,60,100]);
for(const x of ['0,50,99','0,50,50,100','0,1,100','0,,100','0,1e2','5,100','0,101,100'])assert.throws(()=>gridBounds(x));
console.log('Manual OCR grid boundary tests passed.');

import {sampledForeground,repairRectangle,smoothChroma} from '../cloudflare-rh/public/toolbox/toolbox-image.js';
const colorFixture=new Uint8ClampedArray(7*5*4).fill(255);
for(const [x,y] of [[1,1],[1,2],[2,2],[5,3]]){const i=(y*7+x)*4;colorFixture[i+1]=colorFixture[i+2]=0}
const fg=sampledForeground(colorFixture,7,5,1,1,0,0,0);
assert.equal(fg[(1*7+1)*4+3],255);assert.equal(fg[(2*7+2)*4+3],255);
assert.equal(fg[(3*7+5)*4+3],0);assert.equal(fg[3],0);assert.equal(colorFixture[3],255);
assert.throws(()=>sampledForeground(colorFixture,7,5,0,0,6,4,0));
const plane=new Uint8ClampedArray(7*7*4);
for(let y=0;y<7;y++)for(let x=0;x<7;x++){const i=(y*7+x)*4;plane.set([20+x*10+y*5,80,100,255],i)}
const damaged=new Uint8ClampedArray(plane);
for(let y=2;y<5;y++)for(let x=2;x<5;x++)damaged.fill(0,(y*7+x)*4,(y*7+x)*4+3);
assert.deepEqual(repairRectangle(damaged,7,7,2,2,3,3,80),plane);
assert.throws(()=>repairRectangle(damaged,7,7,0,0,2,2,80));
const stripes=new Uint8ClampedArray(9*4);for(let i=0;i<9;i++)stripes.set(i%2?[200,80,80,255]:[80,116,80,255],i*4);
const smooth=smoothChroma(stripes,9,1,1,100);
assert.ok(Math.abs(smooth[4*4]-smooth[5*4])<120);
assert.deepEqual(smoothChroma(stripes,9,1,1,0),stripes);
const solidPixels=new Uint8ClampedArray([80,120,160,255,80,120,160,255]);
assert.deepEqual(smoothChroma(solidPixels,2,1,2,100),solidPixels);
console.log('Sampled foreground, harmonic repair and chroma reference tests passed.');

assert.equal(JSON.parse(await execute('ipv4-scope',['172.31.255.255'])).classification,'私有地址');
assert.equal(JSON.parse(await execute('ipv4-scope',['172.32.0.0'])).matchedCidr,null);
assert.equal(JSON.parse(await execute('ipv4-scope',['100.127.255.255'])).matchedCidr,'100.64.0.0/10');
assert.equal(JSON.parse(await execute('ipv4-scope',['255.255.255.255'])).classification,'有限广播');
await assert.rejects(execute('ipv4-scope',['192.168.001.1']));
assert.deepEqual(JSON.parse(await execute('local-record-lookup',['abc\t甲\nABC\t乙\nxyz\t丙','ABC'])).matches,[{key:'abc',value:'甲'},{key:'ABC',value:'乙'}]);
await assert.rejects(execute('local-record-lookup',['abc','abc']));
console.log('Local exact lookup and IPv4 scope boundaries passed.');

const history=JSON.parse(await execute('dynasty-lookup',['1100']));
assert.deepEqual(history.matches.map(r=>r.name),['北宋','辽','西夏']);
assert.equal(JSON.parse(await execute('dynasty-lookup',['-221'])).matches.some(r=>r.name==='秦'),true);
await assert.rejects(execute('dynasty-lookup',['0']));
assert.equal(JSON.parse(await execute('capital-lookup',['JP'])).matches[0].capital,'东京');
const caps=JSON.parse(await execute('capital-lookup',['all']));
assert.equal(caps.matches.length,44);assert.equal(new Set(caps.matches.map(r=>r.code)).size,44);
assert.equal(JSON.parse(await execute('capital-lookup',['ZZ'])).matches.length,0);
assert.deepEqual(JSON.parse(await execute('kinship-lookup',['母亲,哥哥'])).titles,['舅父']);
assert.deepEqual(JSON.parse(await execute('kinship-lookup',['父亲,哥哥'])).titles,['伯父']);
assert.deepEqual(JSON.parse(await execute('kinship-lookup',['哥哥,哥哥,哥哥'])).titles,[]);
await assert.rejects(execute('kinship-lookup',['陌生人']));
assert.equal(JSON.parse(await execute('idiom-chain',['一心一意'])).matches[0].word,'意气风发');
assert.equal(JSON.parse(await execute('idiom-lookup',['亡羊补牢'])).matches.length,1);
assert.equal(JSON.parse(await execute('saying-lookup',['竹篮'])).matches[0].second,'一场空');
console.log('Selected educational lookups and overlapping historical period tests passed.');

import {extractDocumentFields} from '../cloudflare-rh/public/toolbox/toolbox-document-fields.js';
const invoice=extractDocumentFields('invoice-fields','发票号码：００１２３４５６\n开票日期: 2024-02-29\n价税合计: ￥123.45\n税额: 12.00');
assert.deepEqual(invoice.fields.map(f=>f.status),['candidate','candidate','candidate','candidate']);
assert.equal(invoice.fields[0].value,'00123456');assert.equal(invoice.reviewRequired,true);
const ambiguous=extractDocumentFields('invoice-fields','发票号码: 12345678\n发票号码: 87654321\n开票日期: 2025-02-29\n价税合计: abc');
assert.deepEqual(ambiguous.fields.map(f=>f.status),['conflict','invalid-format','invalid-format','missing']);
assert.equal(ambiguous.fields[0].value,null);
assert.equal(extractDocumentFields('waybill-fields','Tracking number: ABC123456').fields[0].value,'ABC123456');
assert.equal(extractDocumentFields('business-card-fields','Email: invalid').fields[3].status,'invalid-format');
assert.equal(extractDocumentFields('license-fields','信用代码: 123').fields[1].status,'invalid-format');
assert.equal(extractDocumentFields('container-fields','Container no: ABCU1234567').fields[0].status,'candidate');
assert.equal(extractDocumentFields('container-fields','Container no: ABCX1234567').fields[0].status,'invalid-format');
assert.throws(()=>extractDocumentFields('__proto__','x'));
assert.throws(()=>extractDocumentFields('invoice-fields','x'.repeat(20001)));
console.log('Local document field candidates, conflicts and validation boundaries passed.');

import {applyMask,sharpenPixels,comicPixels} from '../cloudflare-rh/public/toolbox/toolbox-image.js';
const baseMaskTest=new Uint8ClampedArray([80,90,100,255,80,90,100,128,80,90,100,255]);
const grayMask=new Uint8ClampedArray([0,0,0,255,128,128,128,255,255,255,255,128]);
assert.deepEqual(Array.from(applyMask(baseMaskTest,grayMask,3,1)).filter((_,i)=>i%4===3),[0,64,128]);
assert.deepEqual(Array.from(applyMask(baseMaskTest,grayMask,3,1,'invert')).filter((_,i)=>i%4===3),[255,64,0]);
assert.throws(()=>applyMask(baseMaskTest,grayMask,2,1));
const sharpFixture=new Uint8ClampedArray([100,100,100,255,150,150,150,255,100,100,100,255]);
assert.equal(sharpenPixels(sharpFixture,3,1,100,0)[4],175);
assert.deepEqual(sharpenPixels(sharpFixture,3,1,0,0),sharpFixture);
assert.deepEqual(sharpenPixels(sharpFixture,3,1,100,100),sharpFixture);
const comicFixture=new Uint8ClampedArray([100,100,100,255,100,100,100,255,250,250,250,255]);
const comicOut=comicPixels(comicFixture,3,1,4,50);
assert.equal(comicOut[0],85);assert.equal(comicOut[4],22);assert.equal(comicOut[8],55);
assert.throws(()=>comicPixels(comicFixture,3,1,1,50));
console.log('Explicit mask, classical sharpening and comic filter pixel reference tests passed.');

const syntheticId='000000000000001234',syntheticCard='0000000000005678';
for(const [template,source,key,expected] of [
 ['identity-fields','身份证号: '+syntheticId,'documentNumber','****1234'],
 ['bank-card-fields','卡号: '+syntheticCard+'\n安全码: 999','cardNumber','****5678'],
 ['passport-fields','Passport number: SAMPLE1234','documentNumber','****1234'],
 ['regional-permit-fields','证件号码: SAMPLE5678','documentNumber','****5678'],
 ['vehicle-document-fields','车牌号: 示例A12345','plate','****45'],
 ['bank-receipt-fields','交易金额: 123.45','amount','123.45'],
 ['tax-receipt-fields','实缴税额: 20.00','amount','20.00'],
 ['medical-receipt-fields','个人支付: 10.50','selfPaid','10.50'],
 ['ride-receipt-fields','行程日期: 2024-02-29','date','2024-02-29']]){
 const report=extractDocumentFields(template,source),f=report.fields.find(x=>x.field===key);
 assert.equal(f.value,expected);assert.equal(f.status,'candidate');assert.equal(report.reviewRequired,true);
 assert.ok(!JSON.stringify(report).includes(syntheticId));assert.ok(!JSON.stringify(report).includes(syntheticCard));
}
const conflictId=extractDocumentFields('identity-fields','身份证号: 000000000000001234\n身份证号: 111111111111111234');
assert.equal(conflictId.fields[0].status,'conflict');assert.equal(conflictId.fields[0].value,null);
assert.ok(conflictId.fields[0].candidates.every(x=>x.value==='****1234'));
assert.equal(extractDocumentFields('bank-card-fields','卡号: 无效内容').fields[1].value,'（已隐藏）');
assert.ok(!JSON.stringify(extractDocumentFields('medical-receipt-fields','诊断: 示例诊断\n费用合计: 12')).includes('示例诊断'));
console.log('Nine additional document templates and identifier redaction regression passed.');

const radicals=JSON.parse(await execute('radical-lookup',['江海明诗龘']));
assert.deepEqual(radicals.items.map(r=>r.radical),['氵','氵','日','讠',null]);assert.equal(radicals.count,40);
await assert.rejects(execute('radical-lookup',['a']));
assert.equal(await execute('mars-text',['我们爱学习！']),'莪捫噯學習！');
assert.equal(await execute('mars-text',['abc🙂']),'abc🙂');
const classic=JSON.parse(await execute('classic-name',['论语']));
assert.equal(classic.matches.length,3);
assert.equal(JSON.parse(await execute('classic-name',['all'])).matches.length,10);
console.log('Selected radical, playful text mapping and classical name reference tests passed.');

// Evaluate the actual entry module with a minimal DOM shim in dependency-free preflight.
// Detect top-level TDZ/duplicate IDs and catalog initialization, not browser rendering.
const entries=new Map(),makeNode=()=>({value:'',textContent:'',children:[],dataset:{},attributes:{},replaceChildren(...children){this.children=children},append(...children){this.children.push(...children)},addEventListener(){},setAttribute(k,v){this.attributes[k]=v},querySelectorAll(selector){assert.equal(selector,'button[data-tool-id]');return this.children.filter(x=>x.dataset.toolId)}});
const originalGlobals={document:globalThis.document,window:globalThis.window,location:globalThis.location};
try{
 globalThis.document={getElementById:id=>{if(!entries.has(id))entries.set(id,makeNode());return entries.get(id)},createElement:makeNode};
 globalThis.window={addEventListener(){}};
 globalThis.location={href:'https://example.invalid/toolbox/index.html',search:''};
 await import('../cloudflare-rh/public/toolbox/toolbox.js');
 assert.equal(entries.get('count').textContent,'171 项本地工具 + 18 项私有服务工具');
 const children=entries.get('catalog').children;
 assert.equal(children.length,189);
 assert.equal(new Set(children.map(x=>x.textContent)).size,189);
 assert.equal(new Set(children.map(x=>x.dataset.toolId)).size,189);
 assert.ok(children.every(x=>x.attributes['aria-pressed']==='false'));
 console.log('Toolbox actual entry initialization and catalog count passed.');
}finally{for(const [key,value] of Object.entries(originalGlobals)){if(value===undefined)delete globalThis[key];else globalThis[key]=value}}

import {findPdfText} from '../cloudflare-rh/public/toolbox/toolbox-pdf.js';
assert.equal(findPdfText('ＡＢＣ \n abc ABC','abc').count,3);
assert.equal(findPdfText('ABC abc','ABC','exact').count,1);
assert.equal(findPdfText('a b a\nb','a b').count,2);
assert.equal(findPdfText('abc '.repeat(220),'abc').snippets.length,200);
assert.equal(findPdfText('aaaa','aa').count,2);
assert.throws(()=>findPdfText('abc','a'));
assert.throws(()=>findPdfText('abc','abc','regexp'));
assert.equal(JSON.parse(await execute('glossary-lookup',['充分条件'])).matches[0].word,'充分条件');
assert.equal(JSON.parse(await execute('glossary-lookup',['all'])).count,20);
const generated=JSON.parse(await execute('chinese-name',['欧阳','24'])).names;
assert.equal(new Set(generated).size,24);assert.ok(generated.every(x=>x.startsWith('欧阳')));
await assert.rejects(execute('chinese-name',['x','10']));
await assert.rejects(execute('chinese-name',['林','25']));
assert.equal(JSON.parse(await execute('waste-learning',['纸箱'])).matches[0].category,'常见可回收物');
assert.deepEqual(JSON.parse(await execute('waste-learning',['未知'])).matches,[]);
console.log('Local PDF literal matching, glossary, name and waste learning boundaries passed.');

import {seal,unseal,textHide,textReveal,hidePixels,revealPixels} from '../cloudflare-rh/public/toolbox/toolbox-steg.js';
const stegPass='fixture-password-123',payload=new TextEncoder().encode('若水🙂\nfixture');
const stegPacket=await seal(payload,stegPass);
assert.deepEqual((await unseal(stegPacket,stegPass)).bytes,payload);
await assert.rejects(unseal(stegPacket,'incorrect-password'),/口令/);
const corrupt=stegPacket.slice();corrupt[corrupt.length-1]^=1;
await assert.rejects(unseal(corrupt,stegPass),/损坏/);
const carrier=await textHide('载体文字','若水🙂',stegPass);
assert.equal(await textReveal(carrier,stegPass),'若水🙂');
await assert.rejects(textReveal(carrier.slice(0,-1),stegPass));
const srcPixels=new Uint8ClampedArray(32*32*4).fill(255);srcPixels[3]=0;
const embedded=hidePixels(srcPixels,32,32,stegPacket);
assert.deepEqual(revealPixels(embedded,32,32),stegPacket);
assert.ok(embedded.every((v,i)=>i%4===3?v===srcPixels[i]:Math.abs(v-srcPixels[i])<=1));
assert.throws(()=>hidePixels(new Uint8ClampedArray(4),1,1,stegPacket));
const filePayload=Uint8Array.of(0,255,128,10);
assert.deepEqual(await unseal(await seal(filePayload,stegPass,1),stegPass),{kind:1,bytes:filePayload});
console.log('Authenticated local text/image embedding, capacity and tamper tests passed.');
await import('./check-qq-toolbox-parity.mjs');

import {areaRows,plateRows,areaLookup,plateLookup,schoolLookup} from '../cloudflare-rh/public/toolbox/toolbox-region-data.js';
assert.equal(areaRows.length,320);assert.equal(new Set(areaRows.map(x=>x[0])).size,320);
assert.equal(areaLookup('010').matches[0].place,'北京市');
assert.equal(areaLookup('+8621').matches[0].code,'021');
assert.ok(areaLookup('杭州').matches.some(x=>x.code==='0571'));
assert.equal(areaLookup('all').matches.length,320);
assert.throws(()=>areaLookup('01012345678'));
assert.equal(plateRows.length,31);assert.equal(new Set(plateRows.map(x=>x[0])).size,31);
assert.equal(plateLookup('粤B').matches[0].province,'广东省');
assert.equal(plateLookup('京').matches[0].province,'北京市');
assert.throws(()=>plateLookup('粤B12345'));
const schoolHeader='学校名称\t学校标识码\t主管部门\t所在地\t办学层次\t备注';
const schoolFixture=schoolHeader+'\n示例高校\t0000000001\t示例主管部门\t示例市\t本科\t';
assert.equal(schoolLookup(schoolFixture,'示例','custom').matches[0].code,'0000000001');
assert.throws(()=>schoolLookup(schoolFixture,'all','ordinary'));
assert.throws(()=>schoolLookup(schoolFixture+'\n示例高校二\t0000000001\t示例主管部门\t示例市\t本科\t','all','custom'));
const schoolFull=schoolHeader+'\n'+Array.from({length:2952},(_,i)=>'合成测试学校'+i+'\t'+String(i).padStart(10,'0')+'\t测试主管\t测试市\t本科\t无').join('\n');
assert.equal(schoolLookup(schoolFull,'all','ordinary').matchCount,2952);
assert.equal(schoolLookup(schoolFull,'all','ordinary').matches.length,200);
console.log('Licensed 320-area snapshot, 31 plate province prefixes and full-size school import boundary tests passed.');

assert.equal(schoolLookup(schoolFixture+'\r\n\r\n','示例','custom').matches[0].note,'');
assert.equal(schoolLookup('\uFEFF'+schoolFixture+'\n','all','custom').recordCount,1);
assert.equal(schoolLookup(schoolFixture+'  ','all','custom').matches[0].note,'');
assert.throws(()=>schoolLookup(schoolFixture.slice(0,-1),'all','custom'),/格式/);
import {pronunciationInput,pronunciationLookup} from '../cloudflare-rh/public/toolbox/toolbox-language.js';
assert.deepEqual(pronunciationInput(' 重庆 ','num'),['重','庆']);
assert.throws(()=>pronunciationInput('A','num'));
assert.throws(()=>pronunciationInput('中'.repeat(41),'symbol'));
assert.throws(()=>pronunciationInput('中','bad'));
const fakePinyin=(s,o)=>o.multiple?(s==='重'?['zhong4','chong2']:['qing4']):['chong2','qing4'];
const reading=await pronunciationLookup('重庆','num',async()=>({pinyin:fakePinyin}));
assert.deepEqual(reading.entries[0],{character:'重',contextual:'chong2',readings:['zhong4','chong2']});
await assert.rejects(pronunciationLookup('重','num',async()=>({pinyin:()=>[]})));
console.log('TSV final empty field, pronunciation input and dictionary protocol regressions passed.');

import {foodCount,foodLookup} from '../cloudflare-rh/public/toolbox/toolbox-food-data.js';
assert.equal(foodCount,461);
const banana=foodLookup('香蕉','150').matches.find(r=>r.slug==='banana');
assert.equal(banana.per100g.energyKcal,89);assert.equal(banana.forWeight.energyKcal,133.5);
assert.equal(banana.forWeight.energyKJ,558.564);
assert.equal(foodLookup('173944','100').matches.find(r=>r.slug==='banana')?.fdcId,173944);
assert.equal(foodLookup('all','100').matchCount,461);
assert.equal(foodLookup('all','100').matches.length,50);
assert.ok(foodLookup('broccoli','100').matches.some(x=>x.slug==='broccoli-cooked'));
assert.equal(foodLookup('acorn-squash','100').matches[0].forWeight.sugarsG,null);
assert.throws(()=>foodLookup('banana','0'));
assert.throws(()=>foodLookup('banana','5001'));
assert.throws(()=>foodLookup('banana','1e2'));
assert.throws(()=>foodLookup('banana','100','fake'));
console.log('461 food snapshot, known USDA banana value, portions, missing nutrient and bounds passed.');

import {postalCount,postalLookup} from '../cloudflare-rh/public/toolbox/toolbox-postal-data.js';
import {parseIp,scanCountryCsv,lookupCountry} from '../cloudflare-rh/public/toolbox/toolbox-geo-ip.js';
assert.equal(postalCount,2352);assert.equal(postalLookup('100000').matches[0].place,'Beijing');
assert.ok(postalLookup('北京').matches.some(x=>x.code==='100000'));
assert.equal(postalLookup('all').matchCount,2352);assert.throws(()=>postalLookup('10000'));
assert.equal(parseIp('1.0.0.1').value,16777217n);
assert.equal(parseIp('::ffff:1.0.0.1').value,16777217n);assert.equal(parseIp('::ffff:1.0.0.1').family,4);
assert.equal(parseIp('2001:db8::1').value,0x20010db8000000000000000000000001n);
for(const x of ['01.0.0.1','1.2.3.256','1.2.3.4/24','2001:::1','1:2:3:4:5:6:7','fe80::1%eth0','::ffff:1.2.3.999'])assert.throws(()=>parseIp(x));
assert.equal(scanCountryCsv('16777216,16777471,AU\n16777472,16778239,CN\n',parseIp('1.0.0.1')).hit.countryCode,'AU');
assert.equal(scanCountryCsv('16777216,16777471,AU\n',parseIp('8.8.8.8')).hit,null);
assert.throws(()=>scanCountryCsv('1,8,US\n8,9,CA',parseIp('1.0.0.1')),/不同地区区间冲突/);
// 固定数值快照可能不是按数字升序；只允许确定性排序和同地区区间合并。
const unorderedGeo=scanCountryCsv('16777472,16778239,CN\n16777216,16777471,AU\n16777217,16777220,AU\n',parseIp('1.0.0.1'));
assert.equal(unorderedGeo.sourceOrdered,false);assert.equal(unorderedGeo.count,3);assert.equal(unorderedGeo.normalizedCount,2);
assert.deepEqual(unorderedGeo.hit,{countryCode:'AU',rangeStart:'16777216',rangeEnd:'16777471'});
const mergedGeo=scanCountryCsv('16777210,16777217,AU\n16777217,16777220,AU\n',parseIp('1.0.0.1'));
assert.deepEqual(mergedGeo.hit,{countryCode:'AU',rangeStart:'16777210',rangeEnd:'16777220'});
assert.throws(()=>scanCountryCsv('8,9,CA\n1,8,US',parseIp('1.0.0.1')),/不同地区区间冲突/);
assert.throws(()=>scanCountryCsv('1,4294967296,AU',parseIp('1.0.0.1')),/IPv4 第1行/);
assert.throws(()=>scanCountryCsv('2,1,AU',parseIp('1.0.0.1')),/边界/);
assert.throws(()=>scanCountryCsv('1,2,AU\nbroken',parseIp('1.0.0.1')),/第2行/);
const large6=scanCountryCsv('340282366920938463463374607431768211455,340282366920938463463374607431768211455,US\n1,2,AU',parseIp('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff'));
assert.equal(large6.hit.countryCode,'US');assert.equal(large6.sourceOrdered,false);
assert.equal((await lookupCountry('127.0.0.1',()=>{throw Error('must not fetch')})).status,'special-use');
assert.equal((await lookupCountry('2001:db8::1',()=>{throw Error('must not fetch')})).status,'special-use');
assert.equal((await lookupCountry('1.0.0.1',async()=> '16777216,16777471,AU\n')).countryCode,'AU');
{
// Real upstream IPv6 snapshots can have conflicting intervals. No country is guessed
// for overlapping addresses; unrelated addresses remain queryable, strict mode still fails.
const overlap='10,20,US\n12,14,CA\n15,30,US\n25,35,JP\n40,42,AU\n';
const query=(value)=>scanCountryCsv(overlap,{family:6,value:BigInt(value)},{conflictPolicy:'query'});
assert.deepEqual(query(13).ambiguousCodes,['CA','US']);assert.equal(query(13).hit,null);
assert.deepEqual(query(25).ambiguousCodes,['JP','US']);assert.equal(query(25).hit,null);
assert.equal(query(20).hit.countryCode,'US');assert.equal(query(35).hit.countryCode,'JP');
assert.equal(query(41).hit.countryCode,'AU');assert.equal(query(39).hit,null);
assert.equal(query(41).conflictingRanges,2);assert.deepEqual(query(41).firstConflict,{rows:[1,2],codes:['US','CA']});
assert.equal(query(41).normalizedCount,4);
assert.throws(()=>scanCountryCsv(overlap,{family:6,value:41n}),/不同地区区间冲突/);
assert.throws(()=>scanCountryCsv(overlap+'broken',{family:6,value:41n},{conflictPolicy:'query'}),/格式/);
const query4='16777216,16777471,AU\n16777217,16777218,CA\n16777472,16778239,US\n';
const ambiguous=await lookupCountry('1.0.0.1',async()=>query4);
assert.equal(ambiguous.status,'ambiguous');assert.equal(ambiguous.countryCode,null);assert.equal(ambiguous.country,null);assert.deepEqual(ambiguous.ambiguousCodes,['AU','CA']);
const unique=await lookupCountry('1.0.0.3',async()=>query4);
assert.equal(unique.status,'matched');assert.equal(unique.countryCode,'AU');assert.equal(unique.conflictingRanges,1);
}
console.log('2352 regional postal records, IPv4/IPv6 parsing, strict audit, query conflict isolation and local geolocation passed.');

// Lazy reference dataset tools retain exactly the public execute() result contract.
for(const [id,args,expected] of [
 ['postal-code-lookup',['100000','all'],postalLookup('100000','all')],
 ['food-nutrition-lookup',['香蕉','150','all'],foodLookup('香蕉','150','all')],
 ['telephone-area',['010'],areaLookup('010')],
 ['plate-province',['粤B'],plateLookup('粤B')],
 ['school-list-import',['学校名称\t学校标识码\t主管部门\t所在地\t办学层次\t备注\n示例高校\t0000000001\t示例主管部门\t示例市\t本科\t','示例','custom','all'],schoolLookup('学校名称\t学校标识码\t主管部门\t所在地\t办学层次\t备注\n示例高校\t0000000001\t示例主管部门\t示例市\t本科\t','示例','custom','all')]
])assert.deepEqual(JSON.parse(await execute(id,args)),expected,id);
console.log('Five on-demand reference tools preserve exact execution results.');
