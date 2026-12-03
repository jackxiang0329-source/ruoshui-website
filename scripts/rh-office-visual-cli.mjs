// Admin-only offline bridge; the browser does not need Node or LibreOffice.
import {readFileSync} from 'node:fs';
import {inspectOfficeRaster,compareOfficeVisualTrial} from '../cloudflare-rh/src/latex-ai-office-visual.js';
const input=JSON.parse(readFileSync(0,'utf8'));
if(input.mode==='compare')console.log(JSON.stringify(compareOfficeVisualTrial(input.before,input.after)));
else if(input.mode==='page'){
 const {width,height,path}=input;
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width*height>16000000)throw Error('page budget');
 const bytes=readFileSync(path);
 console.log(JSON.stringify(inspectOfficeRaster({width,height,rgba:bytes})));
}else throw Error('unknown diagnostic mode');
