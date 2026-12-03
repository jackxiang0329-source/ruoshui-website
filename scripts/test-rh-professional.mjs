import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {bytesBase64,decodeProfessionalResult,requestProfessional,loadElegantAssets} from '../cloudflare-rh/src/latex-ai-professional.js';
const encode=s=>bytesBase64(new TextEncoder().encode(s));
const task={op:'pandoc',source:'markdown',target:'latex',data:encode('中文')};
const value={engine:'Pandoc',filename:'converted.tex',data:encode('\\(x^2\\)'),scope:'Review'};
assert.equal(decodeProfessionalResult(value,task).text,'\\(x^2\\)');
assert.throws(()=>decodeProfessionalResult({...value,filename:'../../converted.tex'},task));
assert.throws(()=>decodeProfessionalResult({...value,engine:'Lean 4'},task));
assert.throws(()=>decodeProfessionalResult({...value,data:'not-base64'},task));
assert.throws(()=>decodeProfessionalResult({...value,filename:'converted.docx'},{...task,target:'docx'}));
const origin='https://private.example.com',token='a'.repeat(32),body=JSON.stringify(value);
let calls=0;
const fake=async(url,init)=>{
 calls++;assert.equal(url,origin+'/rhmath-private-native/professional');
 assert.equal(init.headers.Authorization,'Bearer '+token);
 assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
 assert.deepEqual(JSON.parse(init.body),task);
 return new Response(body,{headers:{'Content-Type':'application/json','Content-Length':String(new TextEncoder().encode(body).length)}});
};
assert.equal((await requestProfessional({origin,token,task,fetcher:fake})).text,'\\(x^2\\)');
assert.equal(calls,1);
await assert.rejects(requestProfessional({origin:'http://private.example.com',token,task,fetcher:fake}));
await assert.rejects(requestProfessional({origin,token,task,fetcher:async()=>new Response(body,{headers:{'Content-Type':'application/json','Content-Length':'1'}})}));
const gitHash=data=>createHash('sha1').update(Buffer.from('blob '+data.length+'\0')).update(data).digest('hex');
const expected={custom:['elegantbook','ad8bb9ce1d0669c8846cc90708901b823aedb72e'],elegantnote:['elegantnote','f1edb8d79916ce50418d3e600c94431e8eacd331'],elegantpaper:['elegantpaper','5f9d78c2dd33e724789dc4411b95327bea4ea64a']};
for(const [key,[name,hash]] of Object.entries(expected)){
 const assets=await loadElegantAssets(key,async path=>new Response(await readFile('cloudflare-rh/public'+path)));
 assert.equal(assets.length,3);
 assert.equal(assets[0][0],name+'.cls');
 assert.equal(gitHash(assets[0][1]),hash);
 assert.equal(gitHash(assets[1][1]),'22443139013ab40db49fd63c293bd28363c3548b');
 assert.match(new TextDecoder().decode(assets[2][1]),/github\.com\/ElegantLaTeX\//);
}
assert.deepEqual(await loadElegantAssets('paper',()=>{throw Error('unexpected fetch')}),[]);
console.log('Professional tool protocol and exact Elegant upstream assets regression passed.');
