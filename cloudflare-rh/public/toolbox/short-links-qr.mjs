import qrcode from './vendor/qrcode-generator.mjs';
import {ownSlug} from './short-links-core.mjs';

const INKS=Object.freeze({black:'#111111',green:'#174f40',blue:'#133c75'});
export function shortQr(input,origin,{level='M',ink='black',scale=8}={}){
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.origin!==origin)throw Error('仅支持本站 HTTPS 短链接');
 const slug=ownSlug(input,origin),url=origin+'/s/'+slug;
 if(!/^[\x21-\x7e]+$/.test(url)||url.length>512)throw Error('短链字符或长度超限');
 if(!['M','Q','H'].includes(level)||!Object.hasOwn(INKS,ink)||![4,8,12,16].includes(scale))throw Error('二维码选项无效');
 const code=qrcode(0,level);code.addData(url,'Byte');code.make();
 const size=code.getModuleCount(),quiet=4,pixels=(size+quiet*2)*scale;
 if(size<21||size>177||pixels>4096)throw Error('二维码尺寸超限');
 const matrix=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>code.isDark(y,x)));
 return {url,size,quiet,scale,pixels,ink:INKS[ink],matrix};
}
export function qrSvg(q){
 const {size,quiet,pixels,ink,matrix}=q,total=size+quiet*2;
 const path=matrix.flatMap((row,y)=>row.map((dark,x)=>dark?'M'+(x+quiet)+' '+(y+quiet)+'h1v1h-1z':'')).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+pixels+'" height="'+pixels+'" viewBox="0 0 '+total+' '+total+'" shape-rendering="crispEdges"><rect width="'+total+'" height="'+total+'" fill="#fff"/><path d="'+path+'" fill="'+ink+'"/></svg>';
}
export function paintQr(canvas,q){
 const {pixels,scale,quiet,ink,matrix}=q;
 canvas.width=pixels;canvas.height=pixels;const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('浏览器不支持 Canvas');
 ctx.imageSmoothingEnabled=false;ctx.fillStyle='#ffffff';ctx.fillRect(0,0,pixels,pixels);ctx.fillStyle=ink;
 for(const [y,row] of matrix.entries())for(const [x,dark] of row.entries())if(dark)ctx.fillRect((x+quiet)*scale,(y+quiet)*scale,scale,scale);
}
