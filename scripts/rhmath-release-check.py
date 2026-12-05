"""Dependency-free scientific registry and Python syntax gate; never imports engines."""
import ast
import json
from pathlib import Path
import re
import sys

REGISTRIES={'external-runner':'OPERATIONS','professional':'EXTRA','domains':'OPS','frontier':'OPS','advanced-science':'OPS','research-methods':'OPS','accelerated':'OPS','multiphysics':'OPS','specialist':'OPS','trajectory':'OPS','visual-models':'OPS','coupled':'OPS','comprehensive':'OPS','integrated-science':'OPS'}

def need(ok,msg):
    if not ok:raise ValueError(msg)

def registry(tree,name):
    found=[n.value for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id==name for t in n.targets)]
    need(len(found)==1 and isinstance(found[0],ast.Dict),'expected one literal registry '+name)
    node=found[0];keys=[ast.literal_eval(k) for k in node.keys];need(len(keys)==len(set(keys)),'duplicate registry key');return ast.literal_eval(node)

def operation_index(scripts,trees=None):
    """Read only trusted, fixed registry files; do not import any numerical package."""
    result={}
    for module,name in REGISTRIES.items():
        filename='rhmath-'+module+'.py'
        tree=trees[filename] if trees is not None else ast.parse((scripts/filename).read_text(encoding='utf-8'),filename=filename)
        for op,spec in registry(tree,name).items():
            need(op not in result and isinstance(op,str) and isinstance(spec,tuple) and len(spec)==2 and isinstance(spec[0],str) and isinstance(spec[1],set) and all(isinstance(k,str) for k in spec[1]),'invalid or duplicate operation '+str(op))
            result[op]=(module,spec[0],frozenset(spec[1]))
    return result

def check_recipes(recipes,registered):
    need(isinstance(recipes,list) and 1<=len(recipes)<=64,'invalid recipe catalog')
    ids=set();steps=0
    for item in recipes:
        need(isinstance(item,dict) and set(item)=={'id','title','scope','project'} and all(isinstance(item[k],str) and 0<len(item[k])<=300 for k in ('id','title','scope')) and item['id'] not in ids,'invalid recipe entry')
        ids.add(item['id']);p=item['project']
        need(isinstance(p,dict) and set(p)=={'schema','jobs'} and p['schema'] in ('rhmath-scientific-project/1','rhmath-scientific-project/2') and isinstance(p['jobs'],list) and 1<=len(p['jobs'])<=8,'invalid recipe project')
        need(len(json.dumps(p,ensure_ascii=False,allow_nan=False).encode('utf-8'))<=1100000,'recipe exceeds input budget')
        has_refs=False
        for i,j in enumerate(p['jobs'],1):
            need(isinstance(j,dict) and set(j)=={'schema','engine','operation','parameters'} and j['schema']=='rhmath-external-job/1' and isinstance(j['operation'],str) and isinstance(j['parameters'],dict),'invalid recipe job')
            need(j['operation'] in registered and (j['engine'],set(j['parameters']))==registered[j['operation']],'recipe operation mismatch')
            for v in j['parameters'].values():
                if not isinstance(v,dict):continue
                has_refs=True
                need(p['schema'].endswith('/2') and set(v)=={'$ref'} and isinstance(v['$ref'],dict),'invalid recipe reference')
                r=v['$ref']
                need(set(r)=={'step','path'} and type(r['step']) is int and 1<=r['step']<i and isinstance(r['path'],list) and 1<=len(r['path'])<=12,'invalid recipe reference order')
                need(all(type(k) is int and k>=0 or isinstance(k,str) and 1<=len(k)<=100 and k not in ('__proto__','constructor','prototype') for k in r['path']),'invalid recipe reference path')
            steps+=1
        need(p['schema'].endswith('/2')==has_refs,'noncanonical recipe schema')
    return steps

def check(root):
    scripts=root/'scripts';trees={}
    for p in sorted(scripts.glob('*rhmath*.py')):trees[p.name]=ast.parse(p.read_text(encoding='utf-8'),filename=p.name)
    registered={op:(engine,fields) for op,(_,engine,fields) in operation_index(scripts,trees).items()}
    local=json.loads((scripts/'rhmath-lab-catalog.json').read_text(encoding='utf-8'));web=(root/'cloudflare-rh/src/latex-research-external.js').read_text(encoding='utf-8');match=re.search(r'^export const EXTERNAL_ENGINE_PRESETS=(.*?);$',web,re.M);need(match is not None and json.loads(match.group(1))==local,'web and local catalogs differ')
    seen=set()
    for item in local:
        need(set(item)=={'title','job'} and isinstance(item['title'],str) and item['title'].strip(),'invalid catalog entry');j=item['job'];need(set(j)=={'schema','engine','operation','parameters'} and j['schema']=='rhmath-external-job/1' and isinstance(j['parameters'],dict),'invalid catalog manifest');op=j['operation'];need(op in registered and op not in seen and (j['engine'],set(j['parameters']))==registered[op],'registration mismatch '+str(op));seen.add(op)
    need(seen==set(registered),'missing catalog operation')
    disciplines=json.loads((scripts/'rhmath-research-disciplines.json').read_text(encoding='utf-8'))
    dm=re.search(r'^export const EXTERNAL_RESEARCH_DISCIPLINES=(.*?);$',web,re.M)
    need(isinstance(disciplines,dict) and set(disciplines)==seen and all(isinstance(v,str) and 0<len(v)<=100 for v in disciplines.values()) and dm is not None and json.loads(dm.group(1))==disciplines,'discipline catalog mismatch')
    recipes=json.loads((scripts/'rhmath-scientific-recipes.json').read_text(encoding='utf-8'))
    rm=re.search(r'^export const EXTERNAL_SCIENTIFIC_RECIPES=(.*?);$',web,re.M)
    need(rm is not None and json.loads(rm.group(1))==recipes,'web and local recipes differ')
    steps=check_recipes(recipes,registered)
    return {'schema':'rhmath-release-static/1','status':'passed','pythonFiles':len(trees),'operations':len(seen),'engines':len({v[0] for v in registered.values()}),'disciplines':len(set(disciplines.values())),'recipes':len(recipes),'recipeSteps':steps,'scope':'Python syntax, literal catalog correspondence and recipe reference structure only; not runtime, browser or scientific validation'}

if __name__=='__main__':
    try: print(json.dumps(check(Path(__file__).resolve().parent.parent),ensure_ascii=False))
    except Exception as e: print(json.dumps({'status':'failed','error':str(e)[:500]},ensure_ascii=False));sys.exit(1)
