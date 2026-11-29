// A compile-only virtual root. Never move files or rewrite TeX references.
export function compilePathPlan(paths,main,scope='project'){
 if(!['project','main'].includes(scope)||!paths.includes(main))throw Error('无效编译根目录或主文件');
 const prefix=scope==='main'&&main.includes('/')?main.slice(0,main.lastIndexOf('/')+1):'';
 const pairs=paths.filter(p=>p.startsWith(prefix)).map(p=>[p.slice(prefix.length),p]);
 const excluded=paths.filter(p=>!p.startsWith(prefix));
 return {prefix,engineMain:main.slice(prefix.length),enginePaths:pairs.map(([p])=>p),pairs,excluded};
}
export function restoreCompilePaths(records,plan){
 const lookup=new Map(plan.pairs);
 return records.flatMap(r=>lookup.has(r.path)?[{...r,path:lookup.get(r.path)}]:[]);
}
