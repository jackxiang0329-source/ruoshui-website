import assert from 'node:assert/strict';
import {parseDiagnostics,engineReport,logExcerpt,LOG_LIMIT} from '../cloudflare-rh/src/latex-log.js';
const paths=['main.tex','chapters/proof.tex','chapters/中文 证明.tex'];
const source='./chapters/proof.tex:2: Undefined control sequence.\nl.2 \\RHMathUndefinedCommand';
assert.deepEqual(parseDiagnostics(source,paths).located,[{path:'chapters/proof.tex',line:2,message:'Undefined control sequence.',kind:'error'}]);
assert.equal(parseDiagnostics(source,paths).unlocated.length,0);
assert.equal(parseDiagnostics('"./chapters/中文 证明.tex":3: LaTeX Warning: test',paths).located[0].kind,'warning');
assert.equal(parseDiagnostics('/tmp/chapters/proof.tex:2: error',paths).located.length,0);
assert.equal(parseDiagnostics('! Undefined control sequence.\nl.2 \\bad',paths).located.length,0);
assert.equal(parseDiagnostics('! Undefined control sequence.\nl.2 \\bad',paths).unlocated.length,1);
assert.equal(parseDiagnostics(source+'\n'+source,paths).located.length,1);
assert.equal(parseDiagnostics('LaTeX Warning: Reference undefined',paths).unlocated[0].kind,'warning');
assert.equal(parseDiagnostics('main.tex:0: error',paths).located.length,0);
assert.equal(parseDiagnostics('main.tex:1000001: error',paths).located.length,0);
assert.equal(parseDiagnostics('x'.repeat(410000)+'\n'+source,paths).truncated,true);
assert.equal(parseDiagnostics('x'.repeat(410000)+'\n'+source,paths).located[0].line,2);
console.log('Explicit diagnostic path, ambiguous error safety, deduplication and log bounds passed.');

const only=engineReport('network error','');
assert.match(only.download,/network error/);assert.match(only.preview,/引擎未返回日志/);assert.equal(only.log,'');
const short=engineReport('',source);assert.equal(short.download,source);assert.equal(short.preview,source);
const large=engineReport('',source+'\n'+'x\n'.repeat(100000));
assert.equal(large.previewTruncated,true);assert.equal(large.truncated,false);assert.ok(large.download.length>large.preview.length);
const giant=engineReport('',source+'\n'+'x\n'.repeat(LOG_LIMIT/2));
assert.equal(giant.truncated,true);assert.match(giant.download,/中间日志已省略/);
assert.equal(parseDiagnostics('main.tex:4: Undefined control sequence warningMacro',paths).located[0].kind,'error');
assert.equal(parseDiagnostics('main.tex:4: Class book Warning: test',paths).located[0].kind,'warning');
assert.equal(parseDiagnostics('Class book Warning: test',paths).unlocated[0].kind,'warning');
assert.equal(parseDiagnostics('x'.repeat(410000)+'main.tex:4: fake',paths).located.length,0);
assert.equal(logExcerpt('x'.repeat(500),20).truncated,true);
console.log('Engine-only failure export, bounded preview and conservative log boundaries passed.');

// NFC matching keeps the actual source path; ambiguous names are never guessed.
assert.equal(parseDiagnostics('章节/é.tex:3: error',['章节/e\u0301.tex']).located[0].path,'章节/e\u0301.tex');
assert.equal(parseDiagnostics('章节/é.tex:3: error',['章节/e\u0301.tex','章节/é.tex']).located.length,0);
assert.equal(parseDiagnostics('"字体/中文.fd":2: error',['字体/中文.fd']).located[0].line,2);
assert.equal(parseDiagnostics('章节/é.tex:3: error\r\n章节/é.tex:4: error',['章节/é.tex']).located.length,2);
assert.equal(parseDiagnostics('x'.repeat(410000)+'main.tex:4: fake',['main.tex']).located.length,0);
