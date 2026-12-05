import importlib.util
import pathlib
import threading
import unittest

ROOT=pathlib.Path(__file__).parent

def load(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/(name+'.py'))
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod

pool=load('rhmath-ordered-pool')

class Tests(unittest.TestCase):
    def test_before_start(self):
        for workers in (1,2,4):
            with self.subTest(workers=workers):
                calls=[];out=[]
                pool.ordered_run(range(16),lambda i:calls.append(i),out.append,workers,lambda:True)
                self.assertEqual(calls,[]);self.assertEqual(out,[])

    def test_serial_prefix(self):
        stop=threading.Event();calls=[];out=[]
        def execute(i):calls.append(i);return i
        def publish(i):out.append(i);stop.set()
        pool.ordered_run(range(16),execute,publish,1,stop.is_set)
        self.assertEqual(calls,[0]);self.assertEqual(out,[0])

    def test_parallel_prefix(self):
        stop=threading.Event();barrier=threading.Barrier(2);calls=[];out=[];lock=threading.Lock()
        def execute(i):
            with lock:calls.append(i)
            barrier.wait(timeout=3)
            if i==0:stop.set()
            if not stop.wait(3):raise RuntimeError('cancel not observed')
            return i
        pool.ordered_run(range(16),execute,out.append,2,stop.is_set)
        self.assertEqual(sorted(calls),[0,1]);self.assertEqual(out,[0,1])

    def test_cancel_after_completed_out_of_order(self):
        stop=threading.Event();third=threading.Event();calls=[];out=[];lock=threading.Lock()
        def execute(i):
            with lock:calls.append(i)
            if i==0:
                if not third.wait(3):raise RuntimeError('later slot starved')
            elif i==2:stop.set();third.set()
            return i
        pool.ordered_run(range(16),execute,out.append,2,stop.is_set)
        self.assertEqual(sorted(calls),[0,1,2]);self.assertEqual(out,[0,1,2])

if __name__=='__main__':unittest.main()
