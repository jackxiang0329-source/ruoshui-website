// Same-origin dictionaries; speech is restricted to browser-reported local voices.
const limit=s=>{if(typeof s!=='string'||!s.trim()||s.length>20000)throw Error('请输入1至20000字符的文本');return s};
export function pronunciationInput(raw,mode){
 if(typeof raw!=='string')throw Error('请输入汉字或词语');
 const s=raw.trim(),chars=Array.from(s);
 if(!chars.length||chars.length>40||!chars.every(c=>/^\p{Script=Han}$/u.test(c))||!['symbol','num','none'].includes(mode))throw Error('请输入1–40个汉字及有效声调格式');
 return chars;
}
// Actual same-origin pinyin-pro dictionary, fixed staged version. No synthetic audio.
export async function pronunciationLookup(raw,mode,load=()=>import('/static/ocr/pinyin.mjs')){
 const chars=pronunciationInput(raw,mode),{pinyin}=await load();
 const contextual=pinyin(chars.join(''),{toneType:mode,type:'array'});
 if(!Array.isArray(contextual)||contextual.length!==chars.length||contextual.some(x=>typeof x!=='string'))throw Error('拼音词典返回格式异常');
 const entries=chars.map((character,i)=>{
  const readings=pinyin(character,{toneType:mode,type:'array',multiple:true});
  if(!Array.isArray(readings)||readings.some(x=>typeof x!=='string'))throw Error('多音字词典返回格式异常');
  const known=Array.from(new Set(readings.filter(x=>x!==character&&x.trim())));
  return {character,contextual:contextual[i]===character?null:contextual[i],readings:known};
 });
 return {entries,toneType:mode,scope:'pinyin-pro 3.26.0 词典候选及语境推断；不等同国家审音标准、完整异读词表或真人标准录音。罕见字可能无结果，语境读音需核对。'};
}
export async function languageConvert(id,values){
 if(id==='pronunciation-lookup')return JSON.stringify(await pronunciationLookup(values[0],values[1]),null,2);
 const s=limit(values[0]);
 if(id==='simplified-traditional'){
  const from=values[1],to=values[2],allowed=['cn','t','tw','twp','hk'];
  if(!allowed.includes(from)||!allowed.includes(to)||from===to)throw Error('请选择不同的受支持地区 cn/t/tw/twp/hk');
  const {Converter}=await import('/static/ocr/opencc.mjs');
  return Converter({from,to})(s);
 }
 if(id==='chinese-pinyin'){
  const toneType=values[1];if(!['symbol','num','none'].includes(toneType))throw Error('声调格式仅支持 symbol/num/none');
  const {pinyin}=await import('/static/ocr/pinyin.mjs');
  return pinyin(s,{toneType,nonZh:'consecutive'});
 }
 throw Error('未知语言工具');
}
export function stopSpeech(){globalThis.speechSynthesis?.cancel()}
export async function speakLocal(values,{signal,progress=()=>{}}={}){
 const s=limit(values[0]);if(s.length>2000)throw Error('每次朗读最多2000字符');
 const language=values[1],rate=Number(values[2]),pitch=Number(values[3]);
 if(!['zh-CN','zh-TW','en-US','en-GB'].includes(language)||!values[2].trim()||!values[3].trim()||!Number.isFinite(rate)||rate<.5||rate>2||!Number.isFinite(pitch)||pitch<.5||pitch>2)throw Error('语言、语速或音调参数无效');
 if(!globalThis.speechSynthesis||typeof SpeechSynthesisUtterance!=='function')throw Error('浏览器不支持语音朗读');
 const engine=speechSynthesis;
 signal?.throwIfAborted();
 const voices=engine.getVoices().filter(v=>v.localService===true);
 const voice=voices.find(v=>v.lang.toLowerCase().replace('_','-')===language.toLowerCase());
 if(!voice)throw Error('设备未提供所选语言的本地语音；请在系统中安装对应语音包，禁止回退云端');
 engine.cancel();
 return new Promise((resolve,reject)=>{
  const u=new SpeechSynthesisUtterance(s);u.voice=voice;u.lang=language;u.rate=rate;u.pitch=pitch;
  let done=false;
  const finish=(err)=>{if(done)return;done=true;signal?.removeEventListener('abort',abort);err?reject(Error(err)):resolve('本地语音朗读结束（不生成音频文件）')};
  const abort=()=>{engine.cancel();finish('朗读已停止')};
  signal?.addEventListener('abort',abort,{once:true});
  u.onstart=()=>progress('正在本地朗读；点击停止可结束');
  u.onend=()=>finish();u.onerror=e=>finish('朗读失败：'+String(e.error||'未知错误'));
  engine.speak(u);
 });
}
