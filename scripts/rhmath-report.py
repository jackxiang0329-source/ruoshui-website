"""Offline, bounded, escaped HTML research evidence report; no external assets."""
import html
import json
import math
import re

MAX_INPUT=5_000_000
MAX_OUTPUT=1_000_000

def need(ok,message):
    if not ok:raise ValueError(message)

def esc(v):
    return html.escape(str(v),quote=True)

def limited(v,n=300):
    return esc(str(v)[:n])

def render(record,verify,include_values=False):
    need(type(include_values) is bool,'invalid report value selection')
    need(isinstance(record,dict) and len(json.dumps(record,ensure_ascii=False,allow_nan=False).encode('utf-8'))<=MAX_INPUT,'invalid or oversized report record')
    checked=verify(record)
    project=json.loads(record['projectJson'])
    env=json.loads(record['environmentJson']) if checked['environmentVerified'] else {}
    def hash_text(v):
        need(isinstance(v,str) and re.fullmatch(r'[0-9a-f]{64}',v),'invalid SHA-256 field')
        return v
    def row(k,v):
        return '<tr><th>'+limited(k)+'</th><td>'+limited(v,500)+'</td></tr>'
    parts=['<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;"><title>RHMath 科研执行报告</title><style>body{font:16px system-ui,sans-serif;margin:2rem auto;max-width:900px;padding:0 1rem;color:#182b27}table{border-collapse:collapse;width:100%;margin:1rem 0}th,td{text-align:left;border-bottom:1px solid #ddd;padding:.5rem;overflow-wrap:anywhere}th{width:35%}code{overflow-wrap:anywhere}section{margin:2rem 0}p{line-height:1.6}@media print{body{margin:0}section{break-inside:avoid}}</style></head><body><h1>RHMath 科研执行报告</h1><p>已核验记录指纹与任务对应关系；不是独立科学验证、真实性签名或重新计算。原始 JSON 是完整的可复现记录。</p><table>']
    parts.extend([row('计划步骤',checked['plannedSteps']),row('完成步骤',checked['completedSteps']),row('失败步骤',checked['failedStep'] if checked['failedStep'] is not None else '无'),row('项目 SHA-256',hash_text(record['projectSha256'])),row('环境记录', '已核验指纹' if checked['environmentVerified'] else '缺失'),row('数值摘要','显式包含有限标量' if include_values else '已省略')])
    if checked['environmentVerified']:
        parts.extend([row('环境 SHA-256',hash_text(record['environmentSha256'])),row('Python',env.get('python','未知')),row('运行平台',env.get('platform','未知')),row('执行模式',env.get('executionMode','未知'))])
    parts.append('</table>')
    for i,job in enumerate(project['jobs']):
        parts.append('<section><h2>步骤 '+str(i+1)+' · '+limited(job['operation'])+'</h2><table>')
        parts.append(row('引擎',job['engine']))
        if i>=len(record['steps']):
            parts.append(row('状态','未执行'))
        else:
            step=record['steps'][i]
            parts.append(row('状态','完成' if step['status']=='completed' else '失败'))
            if step['status']=='failed':
                parts.append(row('错误信息',step['error'] if include_values else '已省略，请查看原始记录'))
            else:
                output=json.loads(step['resultJson'])
                data=output['result']
                parts.extend([row('引擎版本',output.get('engineVersion','未知')),row('输入 SHA-256',hash_text(step['jobSha256'])),row('输出 SHA-256',hash_text(step['resultSha256'])),row('适用范围',data['scope'])])
                if include_values:
                    shown=0
                    for key,value in data.items():
                        if type(value) not in (int,float) or not math.isfinite(value):continue
                        parts.append(row(key,value));shown+=1
                        if shown>=48:break
        parts.append('</table></section>')
    parts.append('<p>报告不包含原始输入数组、结果数组或完整源代码，分享前仍须检查方法名称、指纹、适用范围和可选数值是否敏感。</p></body></html>')
    result=''.join(parts)
    need(len(result.encode('utf-8'))<=MAX_OUTPUT,'report output exceeds budget')
    return result
