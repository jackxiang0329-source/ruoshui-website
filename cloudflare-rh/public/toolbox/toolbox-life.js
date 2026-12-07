// User-triggered scrolling sign, no fullscreen requirement or remote content.
export function startLed(values,host,signal){
 const [raw,color,bg,speedRaw]=values,text=String(raw??'').trim(),speed=Number(speedRaw);
 if(!text||Array.from(text).length>80||/[\r\n]/.test(text)||!/^#[0-9a-f]{6}$/i.test(color)||!/^#[0-9a-f]{6}$/i.test(bg)||!String(speedRaw).trim()||!Number.isFinite(speed)||speed<20||speed>300)throw Error('单行1–80字；六位HEX颜色；速度20–300px/s');
 signal?.throwIfAborted();
 const c=document.createElement('canvas');c.width=960;c.height=220;c.style.cssText='display:block;max-width:100%;height:auto;border-radius:8px;';c.setAttribute('role','img');c.setAttribute('aria-label',text);
 const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas不可用');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let frame=0,paused=reduce,position=960,last=null,closed=false;
 const toggle=document.createElement('button');toggle.type='button';toggle.textContent=paused?'播放弹幕':'暂停弹幕';
 const full=document.createElement('button');full.type='button';full.textContent='全屏显示';
 const draw=()=>{ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle=color;ctx.font='bold 104px sans-serif';ctx.textBaseline='middle';if(paused)ctx.fillText(text,20,110,920);else ctx.fillText(text,position,110)};
 const tick=t=>{if(closed||paused)return;if(last!==null)position-=Math.min(100,t-last)*speed/1000;last=t;if(position+ctx.measureText(text).width<0)position=c.width;draw();frame=requestAnimationFrame(tick)};
 const play=()=>{paused=!paused;toggle.textContent=paused?'播放弹幕':'暂停弹幕';cancelAnimationFrame(frame);last=null;draw();if(!paused)frame=requestAnimationFrame(tick)};
 const wrap=document.createElement('div');wrap.append(c,toggle,full);host.append(wrap);toggle.onclick=play;
 full.onclick=async()=>{try{if(document.fullscreenElement===wrap)await document.exitFullscreen();else await wrap.requestFullscreen()}catch{full.textContent='设备不支持全屏'}};
 const stop=()=>{if(closed)return;closed=true;cancelAnimationFrame(frame);signal?.removeEventListener('abort',stop);if(document.fullscreenElement===wrap)void document.exitFullscreen().catch(()=>{});wrap.remove();c.width=c.height=1};
 signal?.addEventListener('abort',stop,{once:true});draw();if(!paused)frame=requestAnimationFrame(tick);return stop;
}
