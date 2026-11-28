import json, pathlib, sys, hashlib, re
root=pathlib.Path('.')
data=json.loads((root/'cloudflare-rh/public/open-math-local-targets.json').read_text())
proofs=json.loads((root/'cloudflare-rh/lean-runner/KnownTargetProofs.json').read_text())['proofs']
by_id={x['id']:x for x in data['targets']}
assert len(set(p['id'] for p in proofs))==len(proofs)
lines=['import Mathlib']
metadata=[]
for i,p in enumerate(proofs):
    row=by_id[p['id']]
    assert row['category']=='known-calibration'
    name=f'om_known_{i}'
    assert not re.search(r'\b(sorry|sorryAx|admit|axiom|native_decide|run_tac)\b',p['tactics'])
    lines.append('theorem '+name+' : '+row['leanType']+' := by\n'+'\n'.join('  '+x for x in p['tactics'].splitlines()))
    lines.append('#print axioms '+name)
    metadata.append({'id':row['id'],'name':name,'leanTypeSha256':hashlib.sha256(row['leanType'].encode()).hexdigest(),'proofSha256':hashlib.sha256(p['tactics'].encode()).hexdigest()})
(root/'mathlib/OMKnown.lean').write_text('\n'.join(lines)+'\n')
pathlib.Path(sys.argv[1]).write_text(json.dumps(metadata))
print('KNOWN_TARGET_PROOF_COUNT',len(metadata))
