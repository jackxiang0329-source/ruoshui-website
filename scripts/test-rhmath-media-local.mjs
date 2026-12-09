import assert from 'node:assert/strict';
import {mediaCommand,mediaExtension,MAX_LOCAL_MEDIA_BYTES} from '../cloudflare-rh/public/toolbox/media-local-core.js';
assert.equal(mediaExtension('TEST.MP4'),'mp4');assert.equal(mediaExtension('test.m3u8'),null);
for(const op of ['mp4','webm','mp3','wav','speech','mute','compress','trim','frame','subtitle']){
 const a=mediaCommand({name:'evil;name.mp4',size:100,operation:op});
 assert.equal(a.input,'input.mp4');assert.equal(a.args.at(-1),a.output);assert.ok(a.args.includes('file,pipe'));assert.ok(!a.args.some(x=>x.includes('evil')));
}
for(const bad of [{size:0},{size:MAX_LOCAL_MEDIA_BYTES+1},{operation:'constructor'},{operation:'trim',duration:121},{operation:'trim',start:-1},{name:'a.m3u8'}])assert.throws(()=>mediaCommand({name:'test.mp4',size:100,operation:'mp4',...bad}));
assert.equal(mediaCommand({name:'a.mp4',size:100,operation:'trim',start:2,duration:4}).args.includes('4'),true);
assert.equal(mediaCommand({name:'a.mp4',size:100,operation:'frame',start:1}).mime,'image/png');
assert.ok(mediaCommand({name:'a.mp4',size:100,operation:'frame',start:1}).args.includes('-frames:v'));
assert.ok(mediaCommand({name:'a.mkv',size:100,operation:'subtitle'}).args.includes('0:s:0'));
assert.throws(()=>mediaCommand({name:'a.mp4',size:100,operation:'frame',start:-1}));
console.log('本地媒体固定指令、输入与资源边界通过');
