// Session-local quick-open tabs. No independent editable copies of files.
// The caller must successfully stage the active draft before switching.
export function createFileTabs(limit=12){
 if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('标签页容量无效。');
 let paths=[],recent=[];
 const views=new Map();
 function touch(path){
  if(typeof path!=='string'||!path)throw Error('标签页路径无效。');
  if(!paths.includes(path))paths.push(path);
  recent=recent.filter(p=>p!==path);recent.push(path);
  while(paths.length>limit){const oldest=recent.shift();paths=paths.filter(p=>p!==oldest);views.delete(oldest)}
 }
 function remove(path){paths=paths.filter(p=>p!==path);recent=recent.filter(p=>p!==path);views.delete(path)}
 return {touch,remove,list:()=>paths.slice(),clear(){paths=[];recent=[];views.clear()},
  clearViews(){views.clear()},
  forgetView(path){views.delete(path)},
  saveView(path,file,view){
   if(!paths.includes(path)||!file||!view)return false;
   const {length,start,end,direction,top,left}=view;
   if(!Number.isSafeInteger(length)||length<0||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||end>length||!['forward','backward','none'].includes(direction)||!Number.isFinite(top)||!Number.isFinite(left)||top<0||left<0)return false;
   views.set(path,{file,length,start,end,direction,top,left});return true;
  },
  readView(path,file,length){
   const view=views.get(path);
   if(!view)return null;
   if(view.file!==file||view.length!==length){views.delete(path);return null}
   const {start,end,direction,top,left}=view;return {start,end,direction,top,left};
  },
  reconcile(valid,active=null){
   const allowed=new Set(valid);
   for(const path of paths.slice())if(!allowed.has(path))remove(path);
   if(active&&allowed.has(active))touch(active);
  },
  rename(from,to){
   if(from===to||!paths.includes(from))return;
   if(typeof to!=='string'||!to)throw Error('标签页路径无效。');
   const view=views.get(from);remove(to);views.delete(from);paths=paths.map(p=>p===from?to:p);recent=recent.map(p=>p===from?to:p);if(view)views.set(to,view);
  }
 };
}
