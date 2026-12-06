"""Explicit opt-in public bibliographic searches, fixed HTTPS providers only."""
import json
import re
import ssl
import urllib.parse
import urllib.request
from datetime import datetime, timezone

ENDPOINTS = {
    'crossref': 'https://api.crossref.org/works',
    'europepmc': 'https://www.ebi.ac.uk/europepmc/webservices/rest/search',
}
MAX_RESPONSE = 2_000_000

def need(ok, message):
    if not ok:
        raise ValueError(message)

def clean(v, limit):
    return ' '.join(v.split())[:limit] if isinstance(v,str) else ''

def first(v, limit):
    return clean(v[0],limit) if isinstance(v,list) and v else ''

def doi(v):
    if not isinstance(v,str):return ''
    d=v.strip().lower()
    if len(d)>512 or not re.fullmatch(r'10\.[0-9]{4,9}/\S+',d):return ''
    if any(ord(c)<32 or ord(c)==127 or 0xd800<=ord(c)<=0xdfff for c in d) or any(part in ('.','..') for part in d.split('/')):return ''
    return d

def year(v):
    if type(v) is int:x=v
    elif isinstance(v,str) and re.fullmatch(r'[0-9]{4}',v):x=int(v)
    else:return None
    return x if 1000<=x<=9999 else None

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        raise ValueError('provider redirect rejected')

def fetch(url):
    u=urllib.parse.urlsplit(url)
    need(u.scheme=='https' and u.netloc in ('api.crossref.org','www.ebi.ac.uk') and not u.fragment,'provider URL forbidden')
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context()))
    req=urllib.request.Request(url,headers={'Accept':'application/json','User-Agent':'RHMath-Literature/1.0'})
    with opener.open(req,timeout=12) as r:
        need(r.status==200 and r.headers.get_content_type() in ('application/json','application/vnd.crossref-api-message+json'),'unexpected provider response')
        raw=r.read(MAX_RESPONSE+1)
    need(len(raw)<=MAX_RESPONSE,'provider response exceeds budget')
    return json.loads(raw)

def search(provider,query,limit=10,transport=fetch):
    need(provider in ENDPOINTS,'unknown literature provider')
    need(isinstance(query,str) and 2<=len(query.strip())<=300 and not any(ord(c)<32 for c in query),'invalid search terms')
    need(type(limit) is int and 1<=limit<=25,'limit outside 1–25')
    query=query.strip()
    if provider=='crossref':
        params={'query.bibliographic':query,'rows':limit,'select':'DOI,title,author,published,container-title'}
    else:
        params={'query':query,'format':'json','resultType':'lite','pageSize':limit}
    url=ENDPOINTS[provider]+'?'+urllib.parse.urlencode(params)
    raw=transport(url)
    need(isinstance(raw,dict),'invalid provider response')
    if provider=='crossref':
        message=raw.get('message'); need(isinstance(message,dict) and isinstance(message.get('items'),list),'invalid Crossref response')
        items=message['items']; total=message.get('total-results')
    else:
        message=raw.get('resultList'); need(isinstance(message,dict) and isinstance(message.get('result'),list),'invalid Europe PMC response')
        items=message['result']; total=raw.get('hitCount')
    records=[]; seen=set(); skipped=0
    for item in items[:limit]:
        if not isinstance(item,dict):
            skipped+=1; continue
        if provider=='crossref':
            title=first(item.get('title'),1000); d=doi(item.get('DOI')); journal=first(item.get('container-title'),500)
            authors=[]
            for a in (item.get('author') or [])[:100] if isinstance(item.get('author'),list) else []:
                if isinstance(a,dict):
                    name=clean(a.get('name'),200) or ', '.join(x for x in [clean(a.get('family'),100),clean(a.get('given'),100)] if x)
                    if name: authors.append(name[:200])
            published=item.get('published'); parts=published.get('date-parts',[]) if isinstance(published,dict) else []
            y=year(parts[0][0]) if isinstance(parts,list) and parts and isinstance(parts[0],list) and parts[0] else None
        else:
            title=clean(item.get('title'),1000); d=doi(item.get('doi')); journal=clean(item.get('journalTitle'),500); y=year(item.get('pubYear'))
            authors=[clean(a,200) for a in clean(item.get('authorString'),20000).split(',') if clean(a,200)][:100]
        if not title:
            skipped+=1; continue
        ident=item.get('id');src=item.get('source')
        pmc_id=(src,ident) if provider=='europepmc' and isinstance(ident,str) and isinstance(src,str) and re.fullmatch(r'[A-Za-z0-9._-]{1,100}',ident) and ident not in ('.','..') and re.fullmatch(r'[A-Z]{2,8}',src) else None
        key=('doi',d) if d else ('pmc',*pmc_id) if pmc_id else ('title',title.casefold(),y)
        if key in seen:
            skipped+=1; continue
        seen.add(key)
        # Never accept an arbitrary URL from remote metadata.
        link='https://doi.org/'+urllib.parse.quote(d,safe='/():;.-_') if d else ''
        if not link and pmc_id:
            link='https://europepmc.org/article/'+pmc_id[0]+'/'+pmc_id[1]
        records.append({'title':title,'authors':authors,'year':y,'doi':d,'journal':journal,'url':link})
    return {'schema':'rhmath-literature-search/1','provider':provider,'query':query,'retrievedAt':datetime.now(timezone.utc).isoformat(),'totalReported':total if type(total) is int and total>=0 else None,'records':records,'skipped':skipped,'scope':'provider metadata only; first page, not a systematic review, retraction check, full text or independent verification'}
