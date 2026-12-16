// Local preferences only: persist approved registry IDs and opt-in launch history.
export const STORAGE_KEY='ruoshui.personal.v1';
const validIds=rows=>new Set(rows.map(r=>r.id));
export function normalizePersonal(raw,rows){
 const ids=validIds(rows),s=raw&&typeof raw==='object'?raw:{};
 const unique=(a,max)=>Array.isArray(a)?[...new Set(a.filter(x=>typeof x==='string'&&ids.has(x)))].slice(0,max):[];
 const remember=s.remember===true;
 return {schema:1,favorites:unique(s.favorites,100),remember,recent:remember?unique(s.recent,30):[]};
}
export function loadPersonal(storage,rows){
 try{const raw=storage.getItem(STORAGE_KEY);if(raw&&raw.length>32768)throw Error('oversized');return normalizePersonal(raw?JSON.parse(raw):null,rows)}
 catch{return normalizePersonal(null,rows)}
}
export function savePersonal(storage,state,rows){
 const safe=normalizePersonal(state,rows);
 try{storage.setItem(STORAGE_KEY,JSON.stringify(safe));return true}catch{return false}
}
export function toggleFavorite(state,id,rows){
 const s=normalizePersonal(state,rows);if(!validIds(rows).has(id))return s;
 s.favorites=s.favorites.includes(id)?s.favorites.filter(x=>x!==id):[id,...s.favorites].slice(0,100);return s;
}
export function recordLaunch(state,id,rows){
 const s=normalizePersonal(state,rows);if(s.remember&&validIds(rows).has(id))s.recent=[id,...s.recent.filter(x=>x!==id)].slice(0,30);return s;
}
export function setRemember(state,remember,rows){return normalizePersonal({...state,remember:remember===true},rows)}
export function searchRegistry(rows,query='',category=''){
 const terms=[...new Set(String(query).slice(0,160).normalize('NFKC').toLocaleLowerCase('zh-CN').trim().split(/\s+/u).filter(Boolean))];
 return rows.filter(r=>(!category||r.category===category)&&terms.every(t=>[r.name,r.keywords,r.category,r.id].join(' ').normalize('NFKC').toLocaleLowerCase('zh-CN').includes(t))).sort((a,b)=>{
  const rank=r=>terms.filter(t=>!r.name.normalize('NFKC').toLocaleLowerCase('zh-CN').includes(t)).length;
  return rank(a)-rank(b)||a.name.localeCompare(b.name,'zh-CN')||a.id.localeCompare(b.id);
 });
}
