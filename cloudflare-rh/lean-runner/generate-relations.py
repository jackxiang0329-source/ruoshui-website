import json, pathlib, sys, hashlib, re
root=pathlib.Path('.')
catalog=json.loads((root/'cloudflare-rh/public/open-math-local-targets.json').read_text())['targets']
data=json.loads((root/'cloudflare-rh/lean-runner/TargetRelations.json').read_text())
assert data['schema']==1
by_id={r['id']:r for r in catalog}
assert len(by_id)==len(catalog)
sha=lambda s:hashlib.sha256(s.encode()).hexdigest()
lines=['import Mathlib']
metadata=[]
seen=set()
for i,r in enumerate(data['rows']):
    assert r['id'] not in seen and r['left']!=r['right']
    seen.add(r['id'])
    assert r['relation'] in ('iff','implies')
    a,b=by_id[r['left']]['leanType'],by_id[r['right']]['leanType']
    assert not re.search(r'\b(sorry|sorryAx|admit|axiom|native_decide|run_tac)\b',r['tactics'])
    assert all('\n' not in t and '#' not in t for t in (a,b))
    name=f'om_relation_{i}'
    op=' ↔ ' if r['relation']=='iff' else ' → '
    lines.append(f'theorem {name} : ({a}){op}({b}) := by\n'+'\n'.join('  '+x for x in r['tactics'].splitlines()))
    lines.append('#print axioms '+name)
    metadata.append({'id':r['id'],'name':name,'left':r['left'],'right':r['right'],'relation':r['relation'],'leftSha256':sha(a),'rightSha256':sha(b),'proofSha256':sha(r['tactics'])})
(root/'mathlib/OMRelations.lean').write_text('\n'.join(lines)+'\n')
pathlib.Path(sys.argv[1]).write_text(json.dumps(metadata))
print('RELATION_COUNT',len(metadata))
