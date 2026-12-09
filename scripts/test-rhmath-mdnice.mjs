import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {themeHtml,validateOrigin,safeRasterData,safeArticleLink} from '../cloudflare-rh/public/toolbox/mdnice-core.js';
test('separate origin must be explicit, HTTPS and credential-free',()=>{
 const main='https://rhmath.pages.dev';
 assert.equal(validateOrigin({enabled:true,origin:'https://editor.example.org'},main),'https://editor.example.org/');
 for(const origin of [main,'https://editor.example.org/path','https://editor.example.org/?x=1','https://a:b@editor.example.org','javascript:alert(1)','http://editor.example.org','https://editor.example.org:123'])assert.equal(validateOrigin({enabled:true,origin},main),null);
 assert.equal(validateOrigin({enabled:false,origin:'https://editor.example.org'},main),null);
});
test('all eight themes export inline styles without active external resources',()=>{
 for(const t of ['classic','blue','ink','green','warm','purple','slate','rose']){const s=themeHtml('<h2>标题</h2><p>&lt;script&gt;</p><table><tr><td>1</td></tr></table>',t);assert.match(s,/<h2 style="/);assert.match(s,/<td style="/);assert.match(s,/&lt;script&gt;/);assert.doesNotMatch(s,/<script|https?:\/\//)}
 assert.throws(()=>themeHtml('x','constructor'));
});
test('entry and upstream are fail closed by default',()=>{
 const p='cloudflare-rh/public/toolbox/';
 assert.deepEqual(JSON.parse(readFileSync(p+'mdnice-config.json','utf8')),{enabled:false,origin:null});
 assert.match(readFileSync(p+'mdnice.html','utf8'),/src="\/toolbox\/mdnice.js"/);
});

test('bounded theme properties are inlined, not arbitrary CSS',()=>{
 const s=themeHtml('<h1>测试</h1><p>正文</p>','classic',{accent:'#123456',font:20,line:2,width:750});
 assert.match(s,/color:#123456/);assert.match(s,/font:20px\/2/);assert.match(s,/max-width:750px/);
 assert.throws(()=>themeHtml('x','classic',{accent:'red;url(https://x)',font:16,line:1.8,width:680}));
});

test('image data allowlist and article URL scheme validation',()=>{
 assert.equal(safeRasterData('data:image/png;base64,AAAA'),'data:image/png;base64,AAAA');
 for(const v of ['https://example.org/a.png','data:image/svg+xml;base64,AAAA','data:image/png;base64,AAAA" onerror="x','data:image/png;base64,'+'A'.repeat(36001)])assert.equal(safeRasterData(v),null);
 assert.equal(safeArticleLink('https://example.org/a'),'https://example.org/a');
 for(const v of ['javascript:alert(1)','data:text/html,a','https://a:b@example.org','//example.org','file:///x'])assert.equal(safeArticleLink(v),null);
 assert.match(themeHtml('<p>image</p>','classic'),/img-src data:/);
});

test('backup import and SVG controls remain connected',()=>{
 const p='cloudflare-rh/public/toolbox/';
 const html=readFileSync(p+'mdnice.html','utf8'),js=readFileSync(p+'mdnice.js','utf8');
 for(const id of ['backupFile','formulaSource','formulaRun','formulaDownload','formulaPreview'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(js,/\$\('backupFile'\)\.onchange=/);
 assert.match(js,/mergeBackup\(library,imported,id\)/);
 assert.match(js,/import\('\.\/mdnice-formula\.js'\)/);
});

test('scoped CSS is inlined only into approved article tags',()=>{
 const base={accent:'',font:16,line:1.8,width:680};
 const html=themeHtml('<h2>正文</h2><a href="https://example.org">链接</a>','classic',{...base,css:'h2 { color: #123456; font-size: 24px; } a { text-decoration: underline; }'});
 assert.match(html,/<h2 style="[^"]*color:#123456;font-size:24px/);
 assert.match(html,/<a href="https:\/\/example.org" style="text-decoration:underline"/);
 for(const css of ['body {color:#fff}','p {background:url(https://x)}','p {position:fixed}','p {color:#fff!important}','p, h1 {color:#fff}','@import "x";','p {font-size:1000px}'])assert.throws(()=>themeHtml('<p>x</p>','classic',{...base,css}));
});
