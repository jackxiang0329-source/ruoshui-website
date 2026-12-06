"""Shared literal scientific input bounds; no imports of numerical engines."""
import json
import math

MAX_BYTES=1_100_000
MAX_AXIS=8192
MAX_DEPTH=8
MAX_STRING=100_000


def need(ok,message):
    if not ok:raise ValueError(message)


def utf16_within(value,limit):
    # Code-point count is a lower bound; reject oversize strings before encoding.
    return len(value)<=limit and (value.isascii() or len(value.encode('utf-16-le'))//2<=limit)


def validate_value(value,depth=0):
    need(depth<=MAX_DEPTH,'scientific parameter nesting exceeds budget')
    if type(value) in (int,float):
        need(abs(value)<=1e30 and (type(value) is int or math.isfinite(value)),'scientific parameter must be a finite bounded real number')
    elif isinstance(value,str):
        # JavaScript String.length counts UTF-16 code units.
        need(utf16_within(value,MAX_STRING),'scientific string exceeds budget')
    elif isinstance(value,list):
        need(len(value)<=MAX_AXIS,'scientific array axis exceeds budget')
        for item in value:validate_value(item,depth+1)
    else:raise ValueError('scientific parameters require real numbers, strings or arrays')


def validate_parameters(parameters,allow_refs=False):
    need(isinstance(parameters,dict) and type(allow_refs) is bool,'invalid parameter validation request')
    for value in parameters.values():
        if allow_refs and isinstance(value,dict):
            ref=value.get('$ref')
            need(set(value)=={'$ref'} and isinstance(ref,dict) and set(ref)=={'step','path'} and type(ref['step']) is int and 1<=ref['step']<=8,'invalid scientific reference')
            path=ref['path']
            need(isinstance(path,list) and 1<=len(path)<=12 and all(type(k) is int and 0<=k<=2**53-1 or isinstance(k,str) and len(k)>0 and utf16_within(k,100) and k not in ('__proto__','constructor','prototype') for k in path),'invalid scientific reference path')
        else:validate_value(value)


def validate_bytes(value,limit=MAX_BYTES):
    text=json.dumps(value,ensure_ascii=False,allow_nan=False,sort_keys=True,separators=(',',':'))
    need(len(text)<=limit and (text.isascii() or len(text.encode('utf-8'))<=limit),'scientific input exceeds UTF-8 byte budget')
    return text
