// Shared classic-script fixture extraction. Validate before injecting into a browser.
import {Script} from 'node:vm';
export function browserFixtureSource(source,{start,end,prepend=''}){
 if(typeof source!=='string'||!start)throw Error('Invalid fixture source');
 const from=source.indexOf(start);
 if(from<0||source.indexOf(start,from+start.length)!==-1)throw Error('Missing or duplicate fixture start: '+start);
 const to=end===undefined?source.length:source.indexOf(end,from+start.length);
 if(to<from||end!==undefined&&source.indexOf(end,to+end.length)!==-1)throw Error('Missing or duplicate fixture end: '+end);
 const code=prepend+source.slice(from,to).replace(/^export (?=(?:async )?function |const |let |class )/gm,'');
 new Script(code,{filename:'mdnice-browser-fixture.js'});
 return code;
}
