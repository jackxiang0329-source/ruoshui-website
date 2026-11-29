// Native textarea remains the sole editable source. Optional decorative layers never receive input.
export const LIVE_LIMIT=48000,LINE_LIMIT=3000;
export function liveLayout(value,enabled,composing,forcedColors=false){
 const text=String(value);
 if(!enabled)return {active:false,reason:'普通编辑模式'};
 if(composing)return {active:false,reason:'中文输入法组合期间暂用普通编辑'};
 if(forcedColors)return {active:false,reason:'系统高对比度模式使用普通编辑'};
 if(text.length>LIVE_LIMIT)return {active:false,reason:'长文档使用普通编辑（实时高亮上限 48000 字符）'};
 const lines=text.split('\n').length;
 if(lines>LINE_LIMIT)return {active:false,reason:'长文档使用普通编辑（实时行号上限 3000 行）'};
 return {active:true,lines};
}
export function bindLiveSource({field,host,gutter,mirror,toggle,info,mode,highlight}){
 let composing=false,frame=0,lastText=null,lastMode=null,lastLines=0,active=false;
 const forced=matchMedia('(forced-colors: active)');
 const originalWrap=field.getAttribute('wrap');
 function disable(){
  active=false;host.classList.remove('lx-live-active');
  if(originalWrap===null)field.removeAttribute('wrap');else field.setAttribute('wrap',originalWrap);
  gutter.hidden=true;mirror.hidden=true;lastText=null;lastMode=null;lastLines=0;
 }
 function sync(){
  if(!active)return;
  mirror.style.width=field.clientWidth+'px';mirror.style.height=field.clientHeight+'px';
  gutter.style.height=field.clientHeight+'px';
  mirror.scrollTop=field.scrollTop;mirror.scrollLeft=field.scrollLeft;gutter.scrollTop=field.scrollTop;
 }
 function draw(){
  frame=0;
  const text=field.value,plan=liveLayout(text,toggle.checked,composing,forced.matches);
  if(!plan.active){disable();info.textContent=plan.reason;return}
  const currentMode=mode();
  if(lastText!==text||lastMode!==currentMode){
   const frag=document.createDocumentFragment();
   for(const token of highlight(text,currentMode,LIVE_LIMIT).tokens){
    if(token.type==='text')frag.append(document.createTextNode(token.value));
    else{const span=document.createElement('span');span.className='lx-'+token.type;span.textContent=token.value;frag.append(span)}
   }
   // A terminal zero-width character preserves the last empty line.
   frag.append(document.createTextNode('\u200b'));mirror.replaceChildren(frag);
   lastText=text;lastMode=currentMode;
  }
  if(lastLines!==plan.lines){gutter.textContent=Array.from({length:plan.lines},(_,i)=>String(i+1)).join('\n')+'\u200b';lastLines=plan.lines}
  field.setAttribute('wrap','off');host.classList.add('lx-live-active');gutter.hidden=false;mirror.hidden=false;active=true;
  info.textContent='实时行号与语法高亮 · 不自动折行，可横向滚动。';sync();
 }
 function refresh(){if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
 field.addEventListener('input',refresh);
 field.addEventListener('scroll',sync,{passive:true});
 field.addEventListener('compositionstart',()=>{composing=true;disable();refresh()});
 field.addEventListener('compositionend',()=>{composing=false;refresh()});
 field.addEventListener('blur',()=>{if(composing){composing=false;refresh()}});
 toggle.addEventListener('change',refresh);
 forced.addEventListener?.('change',refresh);
 if(typeof ResizeObserver==='function')new ResizeObserver(sync).observe(field);
 else window.addEventListener('resize',sync,{passive:true});
 refresh();return {refresh};
}
