"""One active, explicitly identified loopback project; no persistent user data."""
import re
import threading
import time
import subprocess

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

def communicate(command,text,env,cancelled,timeout=90):
    """Poll an isolated scientific child and always reap it on timeout/cancellation."""
    if cancelled():
        raise ValueError(CANCEL_MESSAGE)
    deadline=time.monotonic()+timeout
    with subprocess.Popen(command,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,encoding='utf-8',env=env) as proc:
        first=True
        try:
            while True:
                if cancelled():
                    raise ValueError(CANCEL_MESSAGE)
                remaining=deadline-time.monotonic()
                if remaining<=0:
                    raise TimeoutError('scientific task exceeded deadline')
                try:
                    stdout,_=proc.communicate(input=text if first else None,timeout=min(.2,remaining))
                    if cancelled():
                        raise ValueError(CANCEL_MESSAGE)
                    return proc.returncode,stdout
                except subprocess.TimeoutExpired:
                    first=False
        except BaseException:
            if proc.poll() is None:
                proc.kill()
            proc.communicate()
            raise
