import {validateGameReply} from './gameanything-ai-core.mjs';
export const PROJECT_KEY='ruoshui-game-projects-v1',PROJECT_MAX=12,VERSION_MAX=5,STORE_LIMIT=1000000;
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
const idOk=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id);
const stamp=t=>Number.isSafeInteger(t)&&t>=0&&t<=8640000000000000;
function nameOf(s){if(typeof s!=='string'||!s.trim()||s.length>100)throw Error('项目名称须为1—100字');return s.trim()}
function snapshot(kind,game,at){
 if(!stamp(at))throw Error('存档时间无效');
 const checked=validateGameReply(kind,JSON.stringify(game));
 return {at,game:checked.game};
}
export function validateProject(raw){
 if(!exact(raw,['id','name','kind','versions'])||!idOk(raw.id)||!Array.isArray(raw.versions)||raw.versions.length<1||raw.versions.length>VERSION_MAX)throw Error('项目结构无效');
 const versions=raw.versions.map(v=>{if(!exact(v,['at','game']))throw Error('版本结构无效');return snapshot(raw.kind,v.game,v.at)});
 if(versions.some((v,i)=>i>0&&v.at<versions[i-1].at))throw Error('版本时间顺序无效');
 return {id:raw.id,name:nameOf(raw.name),kind:raw.kind,versions};
}
export function parseProjects(raw,limit=STORE_LIMIT,max=PROJECT_MAX){
 if(raw===null)return [];
 if(typeof raw!=='string'||raw.length>limit)throw Error('本机工程容量超限');
 const data=JSON.parse(raw);
 if(!exact(data,['schema','projects'])||data.schema!==1||!Array.isArray(data.projects)||data.projects.length>max)throw Error('本机工程存档格式无效');
 const projects=data.projects.map(validateProject);
 if(new Set(projects.map(p=>p.id)).size!==projects.length)throw Error('项目编号重复');
 return projects;
}
export function readProjects(storage){return parseProjects(storage.getItem(PROJECT_KEY))}
export function writeProjects(storage,projects){
 if(!Array.isArray(projects)||projects.length>PROJECT_MAX)throw Error('最多保存12个项目');
 const clean=projects.map(validateProject);
 if(new Set(clean.map(p=>p.id)).size!==clean.length)throw Error('项目编号重复');
 const raw=JSON.stringify({schema:1,projects:clean});
 if(raw.length>STORE_LIMIT)throw Error('本机存档超过100万字符，请先导出并删除旧项目');
 storage.setItem(PROJECT_KEY,raw);return clean;
}
export function createProject(id,name,kind,game,at){
 return validateProject({id,name,kind,versions:[snapshot(kind,game,at)]});
}
export function appendProject(project,kind,game,at){
 const p=validateProject(project);
 if(p.kind!==kind)throw Error('项目类型不同，请另存为新项目');
 if(at<p.versions.at(-1).at)throw Error('系统时间早于上次存档');
 if(p.versions.length>=VERSION_MAX)throw Error('版本已满，请先导出项目或另存为新项目');
 return validateProject({...p,versions:[...p.versions,snapshot(kind,game,at)]});
}
export function exportProject(project){return JSON.stringify({schema:'ruoshui-game-project/1',project:validateProject(project)})}
export const PROJECT_PACKAGE_LIMIT=2000000;
export function importProject(raw,newId){
 if(typeof raw!=='string'||raw.length>PROJECT_PACKAGE_LIMIT||!idOk(newId))throw Error('导入工程格式或容量无效');
 const obj=JSON.parse(raw);
 if(!exact(obj,['schema','project'])||obj.schema!=='ruoshui-game-project/1')throw Error('不是弱水游戏工程');
 const p=validateProject(obj.project);
 return validateProject({...p,id:newId});
}
