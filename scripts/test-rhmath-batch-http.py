import hashlib
import importlib.util
import json
import pathlib
import threading
import unittest
import urllib.request
import urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT=pathlib.Path(__file__).parent

def load(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/(name+'.py')); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m

b=load('rhmath-batch'); stream=load('rhmath-batch-http'); multi=load('rhmath-multiphysics')

def fixture():
    j={'schema':'rhmath-external-job/1','engine':'scipy','operation':'scipy_poisson_3d','parameters':{'source':[[[1,1],[1,1]],[[1,1],[1,1]]],'spacing':[1,1,1]}}
    return {'schema':'rhmath-scientific-batch/1','projects':[{'id':'实验-'+str(i),'project':{'schema':'rhmath-scientific-project/1','jobs':[j]}} for i in range(3)]}

def validate(p):
    if not all(j.get('schema')=='rhmath-external-job/1' and isinstance(j.get('parameters'),dict) for j in p['jobs']):raise ValueError('invalid job')

def execute(p):
    j=p['jobs'][0]; r=multi.run(j['operation'],j['parameters']); h=hashlib.sha256(b.encode(p).encode()).hexdigest()
    return {'schema':'rhmath-scientific-project-result/1','projectSha256':h,'completedSteps':1,'failedStep':None,'result':r}

class Tests(unittest.TestCase):
    def test_real_http(self):
        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*args):pass
            def do_POST(self):
                def start():
                    self.send_response(200);self.send_header('Content-Type','application/x-ndjson');self.end_headers()
                def write(data):self.wfile.write(data);self.wfile.flush()
                try:stream.stream_batch(json.loads(self.rfile.read(int(self.headers['Content-Length']))),b,execute,validate,start,write)
                except ValueError:self.send_error(400)
        server=ThreadingHTTPServer(('127.0.0.1',0),Handler); t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
        try:
            def send(req):return urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:'+str(server.server_port),data=json.dumps(req).encode()),timeout=15)
            with send({'batch':fixture(),'workers':2}) as r:
                self.assertEqual(r.headers['Content-Type'],'application/x-ndjson');rows=[json.loads(x) for x in r]
            self.assertEqual([x['id'] for x in rows[:-1]],['实验-0','实验-1','实验-2']);self.assertEqual(rows[-1]['completedProjects'],3)
            self.assertAlmostEqual(rows[0]['result']['result']['values'][0][0][0],1/3)
            with self.assertRaises(urllib.error.HTTPError) as e:send({'batch':fixture(),'workers':9})
            self.assertEqual(e.exception.code,400)
        finally:server.shutdown();server.server_close();t.join()
    def test_preflight_and_disconnect(self):
        req={'batch':fixture(),'workers':2}; req['batch']['projects'][0]['project']['jobs'][0]['parameters']['device']='cuda';started=[]
        with self.assertRaisesRegex(ValueError,'one worker'):stream.stream_batch(req,b,execute,validate,lambda:started.append(1),lambda x:None)
        self.assertEqual(started,[])
        calls=[]
        def record(p):calls.append(p);return execute(p)
        def disconnected(data):raise BrokenPipeError()
        self.assertIsNone(stream.stream_batch({'batch':fixture(),'workers':1},b,record,validate,lambda:None,disconnected));self.assertEqual(len(calls),1)
    def test_explicit_batch_cancel(self):
        session=load('rhmath-project-control').Session('a'*32);rows=[];calls=[]
        def run(p):calls.append(p);return execute(p)
        def write(raw):
            row=json.loads(raw);rows.append(row)
            if row.get('schema')=='rhmath-batch-project/1':session.event.set()
        self.assertIsNone(stream.stream_batch({'batch':fixture(),'workers':1},b,run,validate,lambda:None,write,session=session))
        self.assertEqual(len(calls),1);self.assertEqual(rows[0]['status'],'completed')
        self.assertEqual(rows[1]['schema'],'rhmath-batch-stream-error/1');self.assertIn('cancelled',rows[1]['error'])
        self.assertEqual(session.snapshot()['completedSteps'],1)
        child=load('rhmath-project-control').BatchChild(session)
        with self.assertRaisesRegex(ValueError,'cancelled'):child.check()
    def test_disconnect_signals_active_children(self):
        session=load('rhmath-project-control').Session('b'*32)
        def disconnected(data):raise BrokenPipeError()
        self.assertIsNone(stream.stream_batch({'batch':fixture(),'workers':1},b,execute,validate,lambda:None,disconnected,session=session))
        self.assertTrue(session.cancelled())
    def test_isolation(self):
        out=[];calls=[]
        def run(p):
            calls.append(p)
            if len(calls)==2:raise ValueError('fixture failed')
            return execute(p)
        self.assertFalse(stream.stream_batch({'batch':fixture(),'workers':1},b,run,validate,lambda:None,out.append))
        rows=[json.loads(x) for x in out];self.assertEqual([x['status'] for x in rows[:-1]],['completed','failed','completed']);self.assertEqual(rows[-1]['failedProjects'],1)
if __name__=='__main__':unittest.main()
