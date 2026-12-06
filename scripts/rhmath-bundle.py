"""Portable research artifact bundles: explicit selection, bounded input, no execution or network."""
import hashlib
import json
from datetime import datetime, timezone
from collections import Counter
MAX_BUNDLE=12_000_000
MAX_ARTIFACT=5_000_000
MAX_ITEMS=20
SCHEMA='rhmath-research-bundle/1'

def encode(value):
    return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)

def digest(value):
    return hashlib.sha256(encode(value).encode('utf-8')).hexdigest()

def need(ok,message):
    if not ok:raise ValueError(message)

def bounded(value,limit):
    need(len(encode(value).encode('utf-8'))<=limit,'bundle or artifact exceeds byte budget')

def make(artifacts):
    need(isinstance(artifacts,list) and 1<=len(artifacts)<=MAX_ITEMS,'select 1–20 research artifacts')
    body={'schema':SCHEMA,'artifacts':artifacts}
    out={**body,'sha256':digest(body)}
    bounded(out,MAX_BUNDLE)
    return out

def prepare(bundle,normalize,short):
    """Validate all rows before opening a write transaction. Never trust imported summaries."""
    need(isinstance(bundle,dict) and set(bundle)=={'schema','artifacts','sha256'} and bundle['schema']==SCHEMA,'invalid bundle schema')
    bounded(bundle,MAX_BUNDLE)
    artifacts=bundle['artifacts']
    need(isinstance(artifacts,list) and 1<=len(artifacts)<=MAX_ITEMS,'bundle requires 1–20 artifacts')
    need(bundle['sha256']==digest({'schema':SCHEMA,'artifacts':artifacts}),'bundle digest mismatch')
    seen=set();rows=[]
    for a in artifacts:
        need(isinstance(a,dict) and set(a)=={'id','kind','title','tags','summary','created','payload'},'invalid bundle artifact')
        bounded(a,MAX_ARTIFACT)
        ident=a['id'];kind=a['kind'];title=short(a['title'])
        need(isinstance(ident,str) and ident not in seen,'duplicate artifact in bundle')
        need(isinstance(a['tags'],list) and len(a['tags'])<=20,'invalid tags')
        tags=sorted(set(short(t,50) for t in a['tags']))
        need(isinstance(a['created'],str) and 0<len(a['created'])<=100 and isinstance(a['summary'],dict),'invalid artifact metadata')
        payload,summary=normalize(kind,a['payload'])
        need(ident==digest({'kind':kind,'payload':payload}),'artifact digest mismatch')
        rows.append({'id':ident,'kind':kind,'title':title,'tags':tags,'summary':summary,'payload':payload})
        seen.add(ident)
    return rows

def preview(bundle,rows,existing):
    return {'schema':'rhmath-bundle-preview/1','sha256':bundle['sha256'],'items':len(rows),'newItems':sum(r['id'] not in existing for r in rows),'existingItems':sum(r['id'] in existing for r in rows),'kinds':dict(Counter(r['kind'] for r in rows)),'artifacts':[{'id':r['id'],'kind':r['kind'],'title':r['title'],'alreadyPresent':r['id'] in existing} for r in rows],'scope':'content integrity and record correspondence only; no authentication, dataset-to-job linkage or scientific validity assertion'}

def import_rows(db,rows):
    """Caller owns a single SQLite transaction; existing artifacts and metadata are preserved."""
    added=0;created=datetime.now(timezone.utc).isoformat()
    for r in rows:
        cursor=db.execute('INSERT OR IGNORE INTO artifacts VALUES (?,?,?,?,?,?,?)',(r['id'],r['kind'],r['title'],encode(r['tags']),encode(r['payload']),encode(r['summary']),created))
        added+=cursor.rowcount
    return {'schema':'rhmath-bundle-import/1','imported':added,'existing':len(rows)-added,'total':len(rows)}
