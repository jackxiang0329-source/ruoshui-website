import assert from 'node:assert/strict';
import {mediaInput,mediaResult,mediaGateway} from '../cloudflare-rh/src/media-gateway.mjs';
const base=new URL('https://media.example.org/'),env={COBALT_API_URL:base.href,COBALT_API_KEY:'00000000-0000-4000-8000-000000000001',RHMATH_MEDIA_ACCESS_TOKEN:'example-test-only-access-token',RHMATH_MEDIA_BUDGET_DB:{prepare(){return {bind(){return {first:async()=>({minute_count:1,day_count:1})}}}}}};
const origin='https://rhmath.pages.dev',data={url:'https://www.youtube.com/watch?v=example',downloadMode:'audio',audioFormat:'opus'};
assert.equal(mediaInput(data).localProcessing,'disabled');
for(const url of ['http://youtube.com','https://youtube.com.evil.org','https://127.0.0.1','https://user@youtube.com','https://youtube.com:8443','javascript:alert(1)'])assert.equal(mediaInput({url}),null);
assert.equal(mediaInput({...data,downloadMode:'invalid'}),null);
assert.equal(mediaResult({status:'tunnel',url:'https://evil.org/tunnel'},base),null);
assert.equal(mediaResult({status:'redirect',url:'javascript:alert(1)'},base),null);
assert.equal(mediaResult({status:'redirect',url:'https://127.0.0.1/'},base),null);
assert.equal(mediaResult({status:'picker',picker:[{type:'video',url:'https://cdn.example.org/v'}]},base).picker.length,1);
const request=(body=data,access=env.RHMATH_MEDIA_ACCESS_TOKEN,site=origin)=>new Request(origin+'/api/media/resolve',{method:'POST',headers:{Origin:site,'Content-Type':'application/json','X-RHMath-Media-Access':access},body:JSON.stringify(body)});
let calls=0;const upstream=async(url,opts)=>{calls++;assert.equal(url,base.href);assert.equal(opts.headers.Authorization,'Api-Key '+env.COBALT_API_KEY);assert.equal(opts.redirect,'error');assert.equal(JSON.parse(opts.body).audioFormat,'opus');return Response.json({status:'tunnel',url:base.href+'tunnel?id=abc',filename:'sample.mp3'})};
assert.equal((await mediaGateway(request(),{},upstream)).status,503);
assert.equal((await mediaGateway(request(data,'wrong'),env,upstream)).status,401);
assert.equal((await mediaGateway(request(data,env.RHMATH_MEDIA_ACCESS_TOKEN,'https://evil.org'),env,upstream)).status,403);
assert.equal((await mediaGateway(request({url:'https://evil.org'}),env,upstream)).status,400);
assert.equal(calls,0);
const r=await mediaGateway(request(),env,upstream);assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal((await r.json()).filename,'sample.mp3');assert.equal(calls,1);
assert.equal((await mediaGateway(request(),env,async()=>new Response('',{status:429}))).status,429);
assert.equal((await mediaGateway(request(),env,async()=>Response.json({status:'local-processing'}))).status,422);
assert.equal((await mediaGateway(request(),env,async()=>Response.json({status:'error',error:{code:'error.api.test'}}))).status,502);
assert.equal((await mediaGateway(request(),env,async()=>Response.json({status:'redirect',url:'https://cdn.example.org/v'}))).status,200);
assert.equal((await mediaGateway(request(),env,async()=>new Response('x'.repeat(132000)))).status,502);
assert.deepEqual(await (await mediaGateway(new Request(origin+'/api/media/config'),env)).json(),{enabled:true,accessRequired:true});
console.log('RHMath 媒体网关：输入、鉴权、响应、安全边界及模拟上游回归通过');

const config=new Request(origin+'/api/media/config');
for(const bad of [{COBALT_API_KEY:'invalid'},{COBALT_API_URL:'https://api.cobalt.tools/'},{COBALT_API_URL:'https://x.cobalt.tools/'},{COBALT_API_URL:'https://127.0.0.1/'},{COBALT_API_URL:'https://[::1]/'},{RHMATH_MEDIA_ACCESS_TOKEN:'x'.repeat(513)}])assert.equal((await (await mediaGateway(config,{...env,...bad})).json()).enabled,false);
assert.deepEqual(mediaInput({...data,videoQuality:'4320',audioBitrate:'320',filenameStyle:'pretty',disableMetadata:true}),{url:data.url,downloadMode:'audio',videoQuality:'4320',audioFormat:'opus',audioBitrate:'320',filenameStyle:'pretty',disableMetadata:true,localProcessing:'disabled',alwaysProxy:false});
for(const bad of [{videoQuality:'999'},{audioBitrate:320},{filenameStyle:'unknown'},{disableMetadata:'true'}])assert.equal(mediaInput({...data,...bad}),null);
const probe=(access=env.RHMATH_MEDIA_ACCESS_TOKEN,site=origin)=>new Request(origin+'/api/media/probe',{method:'POST',headers:{Origin:site,'X-RHMath-Media-Access':access}});
let probes=0;
const probeUpstream=async(url,opts)=>{probes++;assert.equal(url,base.href);assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,undefined);assert.equal(opts.redirect,'error');return Response.json({cobalt:{version:'10.0.0',services:['youtube','youtube','vimeo']},secret:'never returned'})};
assert.equal((await mediaGateway(probe('wrong'),env,probeUpstream)).status,401);
assert.equal((await mediaGateway(probe(env.RHMATH_MEDIA_ACCESS_TOKEN,'https://evil.org'),env,probeUpstream)).status,403);
assert.equal(probes,0);
assert.deepEqual(await (await mediaGateway(probe(),env,probeUpstream)).json(),{reachable:true,version:'10.0.0',services:['youtube','vimeo']});
assert.equal(probes,1);
assert.equal((await mediaGateway(probe(),env,async()=>Response.json({cobalt:{version:'<script>',services:[]}}))).status,502);
assert.equal((await mediaGateway(probe(),env,async()=>Response.json({cobalt:{version:'1.0',services:Array(101).fill('youtube')}}))).status,502);
const limited=await mediaGateway(request(),env,async()=>new Response('',{status:429,headers:{'Retry-After':'120'}}));
assert.equal(limited.status,429);assert.equal((await limited.json()).retryAfter,120);
const denied=await mediaGateway(request(),env,async()=>new Response('secret',{status:401}));
assert.equal(denied.status,503);assert.ok(!(await denied.text()).includes('secret'));
for(const link of ['https://[::1]/x','https://foo.lan/x','https://localhost./x','https://foo.home/x'])assert.equal(mediaResult({status:'redirect',url:link},base),null);
console.log('高级媒体参数、实例探测、配置拒绝与限流回归通过');

assert.equal(mediaInput({url:'https://youtube.com/watch?v=abc#fragment'}).url,'https://youtube.com/watch?v=abc');
assert.equal((await mediaGateway(probe(),env,async()=>{throw Error('offline')})).status,502);
assert.equal((await mediaGateway(new Request(origin+'/api/media/resolve',{method:'GET'}),env,upstream)).status,405);
assert.equal((await mediaGateway(new Request(origin+'/api/media/resolve',{method:'POST',headers:{Origin:origin,'X-RHMath-Media-Access':env.RHMATH_MEDIA_ACCESS_TOKEN,'Content-Type':'text/plain'},body:'bad'}),env,upstream)).status,415);
assert.equal((await mediaGateway(request({url:'https://youtube.com/watch?v='+ 'x'.repeat(13000)}),env,upstream)).status,400);

assert.equal((await mediaGateway(request(),env,async()=>new Response('',{status:403}))).status,503);

// Failed budget reservation must prevent both upstream requests; invalid requests do not consume budget.
let budgetReads=0;const exhausted={prepare(query){budgetReads++;return {bind(){return {first:async()=>null}},first:async()=>({minute_slot:Math.floor(Date.now()/60000),minute_count:10,day_slot:Math.floor(Date.now()/86400000),day_count:300})}}};
const budgetEnv={...env,RHMATH_MEDIA_BUDGET_DB:exhausted};const forbidden=async()=>{throw Error('unexpected upstream')};
assert.equal((await mediaGateway(request({url:'https://evil.org'}),budgetEnv,forbidden)).status,400);assert.equal(budgetReads,0);
for(const req of [request(),probe()]){const response=await mediaGateway(req,budgetEnv,forbidden);assert.equal(response.status,429);assert.match(response.headers.get('Retry-After'),/^\d+$/);assert.ok((await response.json()).retryAfter>=1)}
for(const req of [request(),probe()])assert.equal((await mediaGateway(req,{...env,RHMATH_MEDIA_BUDGET_DB:null},forbidden)).status,503);
