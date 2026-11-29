import assert from 'node:assert/strict';
import {advancedUrl} from '../cloudflare-rh/src/latex-advanced.js';
const origin='https://rhmath.pages.dev';
assert.equal(advancedUrl('https://latex.example.org',origin),'https://latex.example.org/texlyre/rhmath-quick/');
assert.equal(advancedUrl('http://127.0.0.1:4173/texlyre/',origin),'http://127.0.0.1:4173/texlyre/rhmath-quick/');
assert.equal(advancedUrl('http://localhost:4173',origin),'http://localhost:4173/texlyre/rhmath-quick/');
for(const u of ['https://rhmath.pages.dev','http://latex.example.org','javascript:alert(1)','https://user:pass@latex.example.org','https://latex.example.org/?token=x','https://latex.example.org/#x','https://latex.example.org/random'])assert.throws(()=>advancedUrl(u,origin));
console.log('RHMath advanced compiler URL validation passed.');
