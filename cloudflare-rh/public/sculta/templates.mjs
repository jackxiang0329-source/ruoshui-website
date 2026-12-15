// Deterministic educational geometry; no API call.
export function templateScript(kind,raw){
 const number=(key,min,max)=>{const value=raw[key];if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()==='')throw Error('请输入 '+key);const x=Number(value);if(!Number.isFinite(x)||x<min||x>max)throw Error(key+' 超出允许范围');return x};
 const n=x=>String(Number(x.toPrecision(10)));
 const p=(x,y,z)=>[x,y,z].map(n).join(', ');
 const lines=['units("mm")'];
 if(kind==='sphere'){let r=number('a',.1,1000);lines.push('surface = sphere('+n(r)+', segs=48, rings=24)')}
 else if(kind==='ellipsoid'){let a=number('a',.1,1000),b=number('b',.1,1000),c=number('c',.1,1000);lines.push('surface = sphere(1, segs=48, rings=24) | scale('+p(a,b,c)+')')}
 else if(kind==='torus'){let R=number('a',.2,1000),r=number('b',.1,500);if(r>=R)throw Error('小半径必须小于大半径');lines.push('surface = torus('+n(R)+', '+n(r)+', segs=64, rings=24)')}
 else if(kind==='cone'){let r=number('a',.1,1000),h=number('b',.1,1000);lines.push('surface = cone('+n(r)+', 0, '+n(h)+', segs=48)')}
 else if(kind==='water'){let d=number('a',1,100),theta=104.5*Math.PI/180;lines.push('oxygen = sphere('+n(d*.32)+') | color(0.85, 0.1, 0.1)','hydrogen1 = sphere('+n(d*.22)+') | move('+p(d,0,0)+') | color(0.95, 0.95, 0.95)','hydrogen2 = sphere('+n(d*.22)+') | move('+p(d*Math.cos(theta),d*Math.sin(theta),0)+') | color(0.95, 0.95, 0.95)')}
 else if(kind==='bcc'||kind==='fcc'||kind==='sc'){let a=number('a',1,1000),r=a*.09,i=0;const centers=[];for(const x of [0,a])for(const y of [0,a])for(const z of [0,a])centers.push([x,y,z]);if(kind==='bcc')centers.push([a/2,a/2,a/2]);if(kind==='fcc')for(const v of [0,a])centers.push([v,a/2,a/2],[a/2,v,a/2],[a/2,a/2,v]);for(const center of centers)lines.push('site'+(++i)+' = sphere('+n(r)+', segs=16, rings=8) | move('+p(...center)+')')}
 else throw Error('未知模板');
 return lines.join('\n');
}
