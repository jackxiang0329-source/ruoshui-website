import {ASR_RELEASE,ASR_LANGUAGES} from './media-asr-contract.js';
import {SPEECH_PREPROCESS_MODES,SPEECH_BATCH_MAX_BYTES} from './media-speech-audio.js';
// 手动本地文件，不使用浏览器持久存储。算法或模型行为变更时必须升级格式版本。
export const CHECKPOINT_VERSION=1,CHECKPOINT_MAX_BYTES=8*1024*1024;
export async function checkpointIdentity(wav,language,target,mode,cryptoApi=globalThis.crypto){
 if(!(wav instanceof Uint8Array)||wav.length<44||wav.length>SPEECH_BATCH_MAX_BYTES||!ASR_LANGUAGES.includes(language)||!Number.isInteger(target)||target<10||target>120||!SPEECH_PREPROCESS_MODES.includes(mode)||!cryptoApi?.subtle)throw Error('无法校验断点音频或参数');
 const digest=new Uint8Array(await cryptoApi.subtle.digest('SHA-256',wav));
 if(digest.length!==32)throw Error('音频哈希无效');
 return {version:CHECKPOINT_VERSION,release:ASR_RELEASE,sha256:Array.from(digest,x=>x.toString(16).padStart(2,'0')).join(''),bytes:wav.length,language,target,mode};
}
export function encodeCheckpoint(identity,records){
 const text=JSON.stringify({...identity,records});
 if(new TextEncoder().encode(text).length>CHECKPOINT_MAX_BYTES)throw Error('断点文件超过 8 MiB');
 return text;
}
export function decodeCheckpoint(text,identity){
 if(typeof text!=='string'||text.length>CHECKPOINT_MAX_BYTES||new TextEncoder().encode(text).length>CHECKPOINT_MAX_BYTES)throw Error('断点文件过大或无效');
 let value;try{value=JSON.parse(text)}catch{throw Error('断点 JSON 无效')}
 if(!value||typeof value!=='object'||Object.keys(identity).some(k=>value[k]!==identity[k])||!Array.isArray(value.records)||value.records.length>130)throw Error('断点与原始音频、模型版本或转写参数不匹配');
 return value.records;
}
