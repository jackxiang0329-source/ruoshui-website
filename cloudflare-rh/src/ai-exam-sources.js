// Public, browser-side CORS reads; no server proxy or platform bypass.
import {fetchWithCancellation} from './latex-ai-project.js';
// Per-submission in-memory authorization. Never persist, log or export fields.
export function captureExamAuthorization(read,signal){
 const initial=read(),fields=Object.freeze({...initial.fields}),files=Object.freeze([...initial.files]),revision=initial.revision;
 const assertCurrent=()=>{
  signal?.throwIfAborted();
  const current=read(),keys=Object.keys(fields);
  if(current.revision!==revision||!fields.consent||Object.keys(current.fields).length!==keys.length||
     keys.some(k=>!Object.hasOwn(current.fields,k)||current.fields[k]!==fields[k])||
     current.files.length!==files.length||files.some((file,i)=>file!==current.files[i]))
   throw Error('资料或发送授权已变化，请重新确认后提交。');
 };
 assertCurrent();
 return Object.freeze({fields,files,assertCurrent});
}
export function publicUrl(raw){
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.port&&u.port!=='443'||u.hash||u.hostname.endsWith('.')||!u.hostname.includes('.')||/^\d+(?:\.\d+){3}$/.test(u.hostname)||/[:\[\]]/.test(u.hostname)||/(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid|onion)$/i.test(u.hostname))throw Error('仅支持无凭据的公网HTTPS域名，不访问IP或内网');
 return u;
}
export function classifyLink(raw){
 const u=publicUrl(raw),h=u.hostname.toLowerCase(),p=u.pathname.toLowerCase(),host=d=>h===d||h.endsWith('.'+d);
 if(/\.(?:srt|vtt)$/.test(p))return {kind:'subtitle',label:'字幕文件',url:u.href};
 if(/\.(?:mp3|wav|m4a|mp4|webm|ogg|flac|mpeg|mpga)$/.test(p))return {kind:'media',label:'媒体直链',url:u.href};
 if(host('youtube.com')||host('youtu.be'))return {kind:'platform',label:'YouTube 视频',url:u.href};
 if(host('bilibili.com')||host('b23.tv'))return {kind:'platform',label:'哔哩哔哩视频',url:u.href};
 return {kind:'web',label:'网页 / 文本资料',url:u.href};
}
export function safeSourceName(raw){const u=publicUrl(raw);return u.origin+u.pathname}
async function bounded(res,max,signal){
 if(Number(res.headers.get('content-length')||0)>max){await res.body?.cancel();throw Error('资料超过大小限制')}
 const reader=res.body?.getReader();if(!reader)throw Error('资料无正文');const chunks=[];let n=0;
 try{for(;;){signal?.throwIfAborted();const {done,value}=await reader.read();signal?.throwIfAborted();if(done)break;n+=value.byteLength;if(n>max)throw Error('资料超过大小限制');chunks.push(value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 signal?.throwIfAborted();const bytes=new Uint8Array(n);let pos=0;for(const v of chunks){bytes.set(v,pos);pos+=v.length}return bytes;
}
// Local and remote subtitles share one bounded decoder and timing validator.
export function decodeSubtitleBytes(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>1000000)throw Error('字幕为空或超过1 MB');
 const encoding=bytes[0]===0xff&&bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe&&bytes[1]===0xff?'utf-16be':'utf-8';
 const value=new TextDecoder(encoding,{fatal:true}).decode(bytes);
 if(value.includes('\0'))throw Error('字幕编码无效；请使用UTF-8或带BOM的UTF-16');
 return value;
}
export function subtitleText(raw){
 if(typeof raw!=='string'||raw.length>1000000||raw.includes('\0'))throw Error('字幕过大或编码无效');
 const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 const blocks=text.split(/\n[ \t]*\n(?:[ \t]*\n)*/),out=[];
 const isVtt=/^WEBVTT(?:[ \t][^\n]*)?(?:\n|$)/.test(blocks[0]||'');
 if(isVtt){if(blocks[0].includes('-->'))throw Error('WEBVTT头部与字幕之间缺少空行');blocks.shift()}
 const stamp='(?:(\\d{1,6}):)?([0-5]\\d):([0-5]\\d)[,.](\\d{3})';
 const pattern=new RegExp('^('+stamp+')\\s+-->\\s+('+stamp+')(?:[ \\t]+[^\\n]*)?$');
 const millis=(h,m,s,ms)=>((Number(h||0)*60+Number(m))*60+Number(s))*1000+Number(ms);
 for(const block of blocks){
  const lines=block.split('\n').map(s=>s.trim());if(!lines[0])continue;
  if(isVtt&&/^(?:NOTE(?:\s|$)|STYLE$|REGION$)/.test(lines[0]))continue;
  const at=lines[0].includes('-->')?0:1,m=pattern.exec(lines[at]||'');
  if(!m)throw Error('字幕时间轴或条目结构无效');
  if(millis(m[2],m[3],m[4],m[5])>=millis(m[7],m[8],m[9],m[10]))throw Error('字幕结束时间必须晚于开始时间');
  const payload=lines.slice(at+1).map(t=>t.replace(/<[^>]{1,300}>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').trim()).filter(Boolean);
  if(!payload.length)continue;
  out.push('['+m[1]+']',...payload);
 }
 if(!out.length)throw Error('未识别有效SRT/VTT字幕');return out.join('\n');
}
export async function readLocalSubtitle(file,signal){
 signal?.throwIfAborted();
 if(!file||!/\.(?:srt|vtt)$/i.test(file.name)||!Number.isSafeInteger(file.size)||file.size<1||file.size>120000||typeof file.arrayBuffer!=='function')throw Error('字幕为空、格式无效或超过120KB');
 const bytes=new Uint8Array(await file.arrayBuffer());signal?.throwIfAborted();
 if(bytes.byteLength!==file.size)throw Error('字幕文件读取长度不一致');
 const text=subtitleText(decodeSubtitleBytes(bytes));signal?.throwIfAborted();return text;
}
function textLimit(s){if(typeof s!=='string'||!s.trim()||new TextEncoder().encode(s).length>90000)throw Error('正文为空或超过90KB，请拆分');return s.trim()}
export function extractHtml(raw,base,doc=document){
 const t=doc.createElement('template');t.innerHTML=raw;const root=t.content; // never attach to live DOM
 const tracks=[...root.querySelectorAll('track[src]')].filter(e=>['captions','subtitles'].includes((e.getAttribute('kind')||'subtitles').toLowerCase())).map(e=>{
  try{const u=publicUrl(new URL(e.getAttribute('src'),base).href);if(u.origin!==new URL(base).origin||!/\.(?:srt|vtt)$/i.test(u.pathname))return null;return {url:u.href,language:(e.getAttribute('srclang')||'').slice(0,30),preferred:e.hasAttribute('default')}}catch{return null}
 }).filter(Boolean);
 const title=(root.querySelector('title')?.textContent||'').trim().slice(0,160);
 for(const e of root.querySelectorAll('script,style,noscript,template,iframe,object,embed,nav,header,footer,aside,form,svg,canvas,video,audio,[hidden],[aria-hidden="true"]'))e.remove();
 const main=root.querySelector('article')||root.querySelector('main')||root;
 for(const e of main.querySelectorAll('p,li,h1,h2,h3,h4,tr,br,pre,blockquote'))e.append(doc.createTextNode('\n'));
 return {title,text:main.textContent.replace(/[ \t\f\v]+/g,' ').replace(/\n\s*\n\s*\n/g,'\n\n').trim(),tracks};
}
export async function fetchLearningSource(raw,{signal,fetcher=fetch,extract=extractHtml,language='zh'}={}){
 const info=classifyLink(raw);
 if(info.kind==='platform')throw Error(info.label+'需平台授权字幕或公开字幕直链，不绕过登录或下载限制');
 if(info.kind==='media')throw Error('不自动下载媒体，请上传有权使用的音频/视频文件');
 const res=await fetchWithCancellation(fetcher,info.url,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal});
 if(!res.ok){await res.body?.cancel();throw Error('资料服务HTTP '+res.status+'，可手动上传字幕或正文')}
 const type=(res.headers.get('content-type')||'').split(';')[0].toLowerCase();
 if(!['text/plain','text/vtt','application/x-subrip','text/html','application/xhtml+xml','application/octet-stream'].includes(type)||type==='application/octet-stream'&&info.kind!=='subtitle'){await res.body?.cancel();throw Error('不支持的链接内容类型')}
 const bytes=await bounded(res,1000000,signal);
 if(info.kind==='subtitle'||type==='text/vtt'||type==='application/x-subrip')return {name:safeSourceName(info.url),text:textLimit(subtitleText(decodeSubtitleBytes(bytes))),kind:'subtitle'};
 const rawText=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 if(type==='text/html'||type==='application/xhtml+xml'){
  const data=extract(rawText,info.url);signal?.throwIfAborted();
  if(data.tracks.length){const track=data.tracks.find(t=>t.language.toLowerCase().startsWith(language))||data.tracks.find(t=>t.preferred)||(data.tracks.length===1?data.tracks[0]:null);
   if(!track)throw Error('存在多个字幕语言，请提供所需字幕直链');const sub=await fetchLearningSource(track.url,{signal,fetcher,extract,language});
   return {name:(data.title||safeSourceName(info.url))+'（字幕 '+(track.language||'未知语言')+'）',text:sub.text,kind:'subtitle'}}
  return {name:data.title||safeSourceName(info.url),text:textLimit(data.text),kind:'web'};
 }
 return {name:safeSourceName(info.url),text:textLimit(rawText),kind:'text'};
}
export const isAudioFile=name=>/\.(?:mp3|wav|m4a|mp4|webm|ogg|flac|mpeg|mpga)$/i.test(name);
export async function transcribeAudio(file,{endpoint,key,model,signal,fetcher=fetch,makeForm=()=>new FormData()}){
 const u=publicUrl(endpoint);if(u.search||!u.pathname.endsWith('/audio/transcriptions')||!key?.trim()||!model?.trim())throw Error('请配置完整转录API地址、模型ID和密钥');
 if(!isAudioFile(file.name)||!file.size||file.size>20*1024*1024)throw Error('媒体文件格式无效或超过20MiB');
 const form=makeForm();form.append('file',file,file.name);form.append('model',model.trim());form.append('response_format','json');
 const res=await fetchWithCancellation(fetcher,u.href,{method:'POST',headers:{Authorization:'Bearer '+key.trim()},body:form,mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal});
 if(!res.ok){await res.body?.cancel();throw Error('转录接口HTTP '+res.status+'，不自动重试')}
 const d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bounded(res,300000,signal)));return textLimit(d.text);
}
