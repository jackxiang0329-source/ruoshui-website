// Read-only format inspection. Never decompress, execute, upload or certify safety.
const fail=m=>{throw Error(m)};
export function fileKind(b){
 const starts=a=>a.every((v,i)=>b[i]===v),ascii=s=>starts([...s].map(c=>c.charCodeAt(0)));
 if(ascii('%PDF-'))return 'PDF';
 if(starts([137,80,78,71,13,10,26,10]))return 'PNG';
 if(starts([255,216,255]))return 'JPEG';
 if(ascii('GIF87a')||ascii('GIF89a'))return 'GIF';
 if(ascii('RIFF')&&String.fromCharCode(...b.slice(8,12))==='WEBP')return 'WebP';
 if(starts([80,75,3,4])||starts([80,75,5,6]))return 'ZIP';
 if(starts([127,69,76,70]))return 'ELF';
 if(ascii('MZ'))return 'MZ';
 if(ascii('dex\n'))return 'DEX';
 if(starts([31,139]))return 'GZIP';
 return 'unknown';
}
export function apkDirectory(b){
 if(!(b instanceof Uint8Array)||b.length<22||b.length>32*1024*1024||fileKind(b)!=='ZIP')fail('无效或超限的APK ZIP');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);
 let end=-1;for(let p=b.length-22;p>=Math.max(0,b.length-65557);p--)if(u32(p)===0x06054b50&&p+22+u16(p+20)===b.length){end=p;break}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail('无效或多卷ZIP');
 const count=u16(end+10),size=u32(end+12),offset=u32(end+16);
 if(!count||count>6000||offset+size!==end||offset>=end)fail('不支持ZIP64或目录超限');
 const names=new Set(),ranges=[],warnings=[];let p=offset,total=0,manifest=false,dex=0,libs=0,v1=false;
 for(let n=0;n<count;n++){
  if(p+46>end||u32(p)!==0x02014b50)fail('中央目录损坏');
  const flag=u16(p+8),method=u16(p+10),crc=u32(p+16),packed=u32(p+20),plain=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),disk=u16(p+34),local=u32(p+42);
  const next=p+46+nl+xl+cl;
  if(!nl||nl>1024||next>end||disk||flag&1||![0,8].includes(method)||packed===0xffffffff||plain===0xffffffff||local+30>offset||u32(local)!==0x04034b50)fail('不支持或损坏的ZIP条目');
  const name=new TextDecoder('utf-8',{fatal:true}).decode(b.slice(p+46,p+46+nl));
  if(name.startsWith('/')||name.includes('\\')||name.includes('\0')||name.split('/').some(s=>s==='..'||s==='.')||names.has(name))fail('重复或危险路径');
  names.add(name);
  const ln=u16(local+26),le=u16(local+28),start=local+30+ln+le;
  if(start>offset||start+packed>offset||ln!==nl||u16(local+6)!==flag||u16(local+8)!==method||!b.slice(local+30,local+30+ln).every((x,i)=>x===b[p+46+i]))fail('本地文件头与目录不一致');
  if(!(flag&8)&&(u32(local+14)!==crc||u32(local+18)!==packed||u32(local+22)!==plain))fail('文件头尺寸不一致');
  ranges.push([local,start+packed]);total+=plain;
  if(total>512*1024*1024)fail('声明解压体积超过512 MiB');
  if(plain>1024*1024&&plain/Math.max(1,packed)>100)warnings.push('高声明压缩比：'+name);
  manifest||=name==='AndroidManifest.xml'&&plain>0;dex+=/^classes(?:[2-9]\d*|1\d+)?\.dex$/.test(name)?1:0;libs+=/^lib\/[^/]+\/[^/]+\.so$/.test(name)?1:0;v1||=/^META-INF\/[^/]+\.(RSA|DSA|EC)$/i.test(name);
  p=next;
 }
 if(p!==end)fail('目录长度不一致');
 ranges.sort((a,b)=>a[0]-b[0]);for(let i=1;i<ranges.length;i++)if(ranges[i][0]<ranges[i-1][1])fail('重叠ZIP条目');
 let signingBlock=false;
 if(offset>=24&&String.fromCharCode(...b.slice(offset-16,offset))==='APK Sig Block 42'){
  const s=v.getBigUint64(offset-24,true);
  if(s>=24n&&s<=BigInt(offset-8)){const start=offset-Number(s)-8;signingBlock=v.getBigUint64(start,true)===s&&ranges.every(r=>r[1]<=start)}
 }
 if(!manifest)fail('缺少AndroidManifest.xml，不识别为APK');
 return {entries:count,declaredUncompressedBytes:total,manifestEntryPresent:manifest,dexEntries:dex,nativeLibraries:libs,v1SignatureFilePresent:v1,apkSigningBlockEnvelopePresent:signingBlock,warnings:warnings.slice(0,50),scope:'只检查ZIP目录/文件头与签名容器外观；未解压、未校验CRC、未解析权限、未验证签名或检测恶意软件。'};
}
// Compare only against an explicitly supplied digest; never imply publisher identity.
export function normalizeExpectedSha256(raw=''){
 if(typeof raw!=='string'||raw.length>256)fail('预期 SHA-256 格式无效');
 const value=raw.trim().toLowerCase();
 if(value&&!/^[a-f0-9]{64}$/.test(value))fail('预期 SHA-256 必须为64位十六进制字符');
 return value;
}
export function compareFileSha256(actual,expected=''){
 const normalized=normalizeExpectedSha256(expected);
 if(typeof actual!=='string'||!/^[a-f0-9]{64}$/.test(actual))fail('实际 SHA-256 格式无效');
 return {expectedSha256:normalized||null,checksumStatus:!normalized?'not-provided':normalized===actual?'matched':'mismatch'};
}
export async function auditFile(id,file,expected=''){
 if(!['file-audit','apk-audit'].includes(id))fail('未知文件检查工具');
 const normalized=normalizeExpectedSha256(expected);
 if(!(file instanceof File)||!file.size||file.size>32*1024*1024)fail('请选择32 MiB以内的非空文件');
 const b=new Uint8Array(await file.arrayBuffer());if(b.length!==file.size)fail('文件读取长度不一致');
 const kind=fileKind(b),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
 const base={name:file.name,size:b.length,headerKind:kind,sha256,...compareFileSha256(sha256,normalized),scope:'仅文件头与用户提供的 SHA-256 比对；匹配不证明来源真实性、签名有效或文件安全。'};
 if(id==='apk-audit')return JSON.stringify({...base,...apkDirectory(b)},null,2);
 return JSON.stringify(base,null,2);
}
