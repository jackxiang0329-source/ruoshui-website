import assert from 'node:assert/strict';
import {mediaCommand,mediaExtension,MAX_LOCAL_MEDIA_BYTES} from '../cloudflare-rh/public/toolbox/media-local-core.js';
assert.equal(mediaExtension('TEST.MP4'),'mp4');assert.equal(mediaExtension('test.m3u8'),null);
for(const op of ['mp4','webm','mp3','wav','mute','compress','trim','frame','subtitle']){
 const a=mediaCommand({name:'evil;name.mp4',size:100,operation:op});
 assert.equal(a.input,'input.mp4');assert.equal(a.args.at(-1),a.output);assert.ok(a.args.includes('file,pipe'));assert.ok(!a.args.some(x=>x.includes('evil')));
}
for(const bad of [{size:0},{size:MAX_LOCAL_MEDIA_BYTES+1},{operation:'constructor'},{operation:'trim',duration:121},{operation:'trim',start:-1},{name:'a.m3u8'}])assert.throws(()=>mediaCommand({name:'test.mp4',size:100,operation:'mp4',...bad}));
assert.equal(mediaCommand({name:'a.mp4',size:100,operation:'trim',start:2,duration:4}).args.includes('4'),true);
assert.equal(mediaCommand({name:'a.mp4',size:100,operation:'frame',start:1}).mime,'image/png');
assert.ok(mediaCommand({name:'a.mp4',size:100,operation:'frame',start:1}).args.includes('-frames:v'));
assert.ok(mediaCommand({name:'a.mkv',size:100,operation:'subtitle'}).args.includes('0:s:0'));
assert.throws(()=>mediaCommand({name:'a.mp4',size:100,operation:'frame',start:-1}));
for(const name of ['mp4',null,undefined,123,'a.m3u8'])assert.equal(mediaExtension(name),null);
for(const [operation,quality,cap] of [['mp4','balanced',1280],['webm','balanced',1280],['mute','balanced',1280],['trim','balanced',1280],['frame','balanced',1280],['compress','balanced',960],['compress','small',640]]){
 const {args}=mediaCommand({name:'input.mkv',size:100,operation,quality});
 const filter=args[args.indexOf('-vf')+1],unit=operation==='frame'?1:2;
 assert.ok(filter.startsWith("scale=w='")&&filter.includes(":h='"));
 assert.equal(filter.split('min('+cap+'/iw,'+cap+'/ih)').length-1,2);
 assert.equal(filter.split('max('+unit+',').length-1,2);
}
console.log('本地媒体固定指令、双向分辨率及资源边界通过');
