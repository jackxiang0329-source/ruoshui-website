import {readdirSync,statSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
export function previewWorker(names){
 const matches=names.filter(x=>/^pdf\.worker[0-9A-Za-z._-]*\.(?:mjs|js)$/.test(x));
 if(matches.length!==1)throw Error('Expected exactly one emitted PDF.js module worker: '+matches.length);
 return 'assets/'+matches[0];
}
export function writePreviewManifest(root){
 const worker=previewWorker(readdirSync(join(root,'assets')));
 const stat=statSync(join(root,worker));
 if(!stat.isFile()||stat.size<=0)throw Error('Missing or empty PDF.js module worker');
 const manifest={schema:1,worker};
 writeFileSync(join(root,'pdf-preview-assets.json'),JSON.stringify(manifest)+'\n');
 return manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.length!==3)throw Error('Usage: preview-assets.mjs <dist-root>');
 console.log('PDF.js preview worker:',writePreviewManifest(process.argv[2]).worker);
}
