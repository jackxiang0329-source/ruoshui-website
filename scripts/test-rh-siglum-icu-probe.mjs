// CI-only direct SDK probe. Never add this to the public static distribution list.
import {build} from 'esbuild';
import {writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const dest=resolve(process.argv[2]||'dist-rh-latex');
await mkdir(dest+'/static/latex',{recursive:true});
await build({entryPoints:['scripts/test-rh-siglum-icu-probe-entry.js'],outfile:dest+'/static/latex/sdk-probe.js',bundle:true,format:'esm',platform:'browser',target:'es2022',alias:{'blake3-wasm/browser.js':'./src/components/tools/siglumHash.ts'},legalComments:'inline'});
await writeFile(dest+'/sdk-probe.html','<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>RHMath CI-only direct SDK probe</title><script type="module" src="/static/latex/sdk-probe.js"></script></html>');
