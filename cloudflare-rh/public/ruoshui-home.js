// 旧首页深链接兼容；新首页的纯锚点和无参数访问留在百宝箱。
import {routeFor,routePath} from './open-math-pages.js';
export function legacyHomeTarget(search='',hash=''){
 if(!search&&(!hash||['#channels','#popular','#search','#about'].includes(hash)))return null;
 const params=new URLSearchParams(search),key=routeFor('/',hash,params.get('problem')||'');
 const target=key==='detail'?'/open-math.html':routePath(key);
 return target+search+hash;
}
if(typeof location!=='undefined'&&['/','/index.html'].includes(location.pathname)){
 const target=legacyHomeTarget(location.search,location.hash);
 if(target)location.replace(target);
}
