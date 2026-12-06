"""One active, explicitly identified loopback project; no persistent user data."""
import re
import threading
import time
import subprocess
import os
import signal

CANCEL_MESSAGE='scientific project cancelled by user'

class Session:
    def __init__(self,ident):
        self.ident=ident
        self.event=threading.Event()
        self.lock=threading.Lock()
        self.started=time.monotonic()
        self.total=0
        self.current=0
        self.completed=0
        self.operation=None
        self.phase='preparing'

    def cancelled(self):
        return self.event.is_set()

    def check(self):
        if self.cancelled():
            raise ValueError(CANCEL_MESSAGE)

    def progress(self,total,current,completed,operation,phase):
        with self.lock:
            self.total=total
            self.current=current
            self.completed=completed
            self.operation=operation
            self.phase=phase

    def snapshot(self):
        with self.lock:
            return {'schema':'rhmath-project-progress/1','id':self.ident,'plannedSteps':self.total,'currentStep':self.current,'completedSteps':self.completed,'operation':self.operation,'phase':self.phase,'cancelRequested':self.cancelled(),'elapsedSeconds':round(time.monotonic()-self.started,2)}

class BatchChild:
    """Share only cancellation, not per-project progress, with a parallel batch."""
    def __init__(self,parent):self.parent=parent
    def cancelled(self):return self.parent.cancelled()
    def check(self):self.parent.check()
    def progress(self,*args):pass

class Registry:
    def __init__(self):
        self.lock=threading.Lock()
        self.active=None

    def start(self,ident):
        if not isinstance(ident,str) or not re.fullmatch(r'[a-f0-9]{32}',ident):
            raise ValueError('invalid project session id')
        with self.lock:
            if self.active is not None:
                raise ValueError('another project session is active')
            self.active=Session(ident)
            return self.active

    def finish(self,session):
        with self.lock:
            if self.active is session:
                self.active=None

    def request(self,data):
        if not isinstance(data,dict) or set(data)!={'id','action'} or data['action'] not in ('status','cancel') or not isinstance(data['id'],str):
            raise ValueError('invalid project control request')
        with self.lock:
            session=self.active
            if session is None or data['id']!=session.ident:
                return None
            if data['action']=='cancel':
                session.event.set()
            return session.snapshot()

def communicate(command,text,env,cancelled,timeout=90,max_output=3_000_000):
    """Bound captured UTF-8 bytes while draining stdout and sending stdin concurrently."""
    if cancelled():raise ValueError(CANCEL_MESSAGE)
    if type(max_output) is not int or max_output<1:raise ValueError('invalid output budget')
    import queue
    result=queue.Queue(maxsize=2)
    deadline=time.monotonic()+timeout
    # A numerical engine may launch children that inherit the result pipe.
    # On POSIX isolate the task group so cancellation also closes those pipes.
    grouped=os.name=='posix'
    with subprocess.Popen(command,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env=env,start_new_session=grouped) as proc:
        def send():
            try:
                with proc.stdin as stream:stream.write(text.encode('utf-8'))
                result.put(('sent',None))
            except BrokenPipeError:result.put(('sent',None))
            except Exception as e:result.put(('error',e))
        def receive():
            try:
                data=bytearray()
                while True:
                    chunk=proc.stdout.read1(min(65536,max_output+1-len(data)))
                    if not chunk:break
                    data.extend(chunk)
                    if len(data)>max_output:raise ValueError('result exceeds budget')
                result.put(('stdout',data))
            except Exception as e:result.put(('error',e))
        threads=[threading.Thread(target=fn,daemon=True) for fn in (send,receive)]
        for t in threads:t.start()
        output=None;sent=False;finished=False
        try:
            while not sent or output is None or proc.poll() is None:
                if cancelled():raise ValueError(CANCEL_MESSAGE)
                remaining=deadline-time.monotonic()
                if remaining<=0:raise TimeoutError('scientific task exceeded deadline')
                if sent and output is not None:
                    try:proc.wait(timeout=min(.05,remaining))
                    except subprocess.TimeoutExpired:pass
                    continue
                try:kind,value=result.get(timeout=min(.05,remaining))
                except queue.Empty:continue
                if kind=='error':raise value
                if kind=='sent':sent=True
                else:output=value
            if cancelled():raise ValueError(CANCEL_MESSAGE)
            decoded=output.decode('utf-8')
            finished=True
            return proc.returncode,decoded
        finally:
            if not finished and grouped:
                try:os.killpg(proc.pid,signal.SIGKILL)
                except ProcessLookupError:pass
            if proc.poll() is None:proc.kill()
            proc.wait()
            for t in threads:t.join()
