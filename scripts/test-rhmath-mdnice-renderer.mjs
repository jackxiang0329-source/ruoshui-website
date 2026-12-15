import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderMarkdown} from '../cloudflare-rh/src/mdnice-renderer.js';
import {themeHtml} from '../cloudflare-rh/public/toolbox/mdnice-core.js';
test('CSDN TOC, numbered footnotes, repeated references and table alignment',()=>{
 const source='# 第一节\n\n甲[^b]，乙[^a]，再次[^b]。\n\n[^a]: 资料A\n[^b]: 资料B\n\n| A | B |\n|:---|---:|\n|1|2|';
 const {body}=renderMarkdown(source,{profile:'csdn',toc:true});
 assert.match(body,/<a href="#rh-h-1">第一节<\/a>/);
 assert.match(body,/<h1 id="rh-h-1">第一节<\/h1>/);
 assert.equal((body.match(/href="#rh-mdnice-note-1"/g)||[]).length,2);
 assert.equal((body.match(/id="rh-mdnice-note-1"/g)||[]).length,1);
 assert.match(body,/id="rh-mdnice-note-1"[^>]*><p>资料B<\/p>/);
 assert.match(body,/id="rh-mdnice-note-2"[^>]*><p>资料A<\/p>/);
 assert.match(body,/href="#rh-mdnice-ref-1-1">返回正文/);
 assert.match(body,/<td align="right">2<\/td>/);
 assert.match(themeHtml(body,'classic'),/<h1 id="rh-h-1" style="/);
});
test('WeChat uses text notes and no internal anchor dependency',()=>{
 const {body}=renderMarkdown('# 标题\n\n注释[^a]与[链接](https://example.org/a)\n\n[^a]: 脚注内容',{profile:'wechat',toc:true});
 assert.match(body,/\[注1\]/);assert.match(body,/脚注内容/);assert.match(body,/外部链接/);
 assert.doesNotMatch(body,/<a\b/);
});
test('formula markup, image CSP and raw HTML remain bounded',()=>{
 const {body,html}=renderMarkdown('行内 $x^2$\n\n$$\n\\frac{1}{2}\n$$\n\n<script>alert(1)</script>\n\n![图片](data:image/png;base64,AAAA)');
 assert.equal((body.match(/data-rh-formula=/g)||[]).length,2);
 assert.match(body,/<math\b/);assert.doesNotMatch(body,/<script\b/);
 assert.match(html,/img-src data:/);
 assert.match(body,/<img src="data:image\/png;base64,AAAA"/);
});
