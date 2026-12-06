"""Opt-in, project-scoped warm child with bounded JSON lines and per-job deadlines."""
import json
import os
import queue
import subprocess
import sys
import threading
import time

MAX_INPUT=1_100_000
MAX_OUTPUT=3_000_000


def encode(v):
    return json.dumps(v,ensure_ascii=False,allow_nan=False,sort_keys=True,separators=(',',':'))


class WarmChild:
    def __init__(self,script,timeout=90):
        self.script=script; self.timeout=timeout; self.child=None; self.used=0
    def __enter__(self):
        return self
    def __exit__(self,*exc):
        self.close()
    def close(self):
        p=self.child; self.child=None
        if p is None:return
        if p.poll() is None:
            p.kill()
        p.wait(timeout=5)
        for f in (p.stdin,p.stdout):
            f.close()
    def request(self,job,cancelled=None):
        if cancelled is not None and cancelled():raise ValueError('scientific project cancelled by user')
        if self.used>=8:raise ValueError('warm project job budget exceeded')
        raw=(encode(job)+'\n').encode('utf-8')
        if len(raw)>MAX_INPUT+1:raise ValueError('job too large')
        if self.child is None:
            if self.used:raise ValueError('warm child is closed; start a new project')
            env=dict(os.environ,OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1',NUMEXPR_NUM_THREADS='1')
            self.child=subprocess.Popen([sys.executable,str(self.script),'--warm-child'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env=env)
        p=self.child;self.used+=1;reply=queue.Queue(maxsize=1)
        def exchange():
            try:
                p.stdin.write(raw);p.stdin.flush();line=p.stdout.readline(MAX_OUTPUT+2);reply.put((True,line))
            except Exception as e:reply.put((False,str(e)))
        t=threading.Thread(target=exchange,daemon=True);t.start()
        try:
            deadline=time.monotonic()+self.timeout
            while True:
                if cancelled is not None and cancelled():raise ValueError('scientific project cancelled by user')
                remaining=deadline-time.monotonic()
                if remaining<=0:raise TimeoutError('warm scientific task exceeded deadline')
                try:ok,line=reply.get(timeout=min(.2,remaining));break
                except queue.Empty:continue
            if cancelled is not None and cancelled():raise ValueError('scientific project cancelled by user')
            if not ok or not line or len(line)>MAX_OUTPUT+1 or not line.endswith(b'\n'):raise ValueError('warm child stopped or exceeded output budget')
            result=json.loads(line)
            if not isinstance(result,dict) or result.get('status')!='completed':raise ValueError(str(result.get('error','engine failed'))[:300] if isinstance(result,dict) else 'invalid child result')
            if result.get('operation')!=job['operation'] or result.get('engine')!=job['engine']:raise ValueError('warm result does not match task')
            return result
        except BaseException:
            # Terminate before closing buffered pipes, unblocking an in-flight read/write.
            if p.poll() is None:p.kill()
            p.wait(timeout=5);t.join(timeout=5);self.close();raise


def child_loop(execute,reader,writer):
    # Only the fixed dispatcher is callable; never evaluate user code.
    import contextlib
    for _ in range(8):
        raw=reader.readline(MAX_INPUT+2)
        if not raw:return
        try:
            if len(raw)>MAX_INPUT+1 or not raw.endswith(b'\n'):raise ValueError('job too large or incomplete')
            job=json.loads(raw)
            with contextlib.redirect_stdout(sys.stderr):result=execute(job)
            data=(encode(result)+'\n').encode('utf-8')
            if len(data)>MAX_OUTPUT+1:raise ValueError('result exceeds budget')
            writer.write(data);writer.flush()
        except Exception as e:
            writer.write((encode({'status':'failed','error':str(e)[:300]})+'\n').encode('utf-8'));writer.flush();return
