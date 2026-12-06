import importlib.util,pathlib,unittest,sys,os,threading,time
P=pathlib.Path(__file__).with_name('rhmath-project-control.py')
s=importlib.util.spec_from_file_location('control',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Tests(unittest.TestCase):
 def test_registry(self):
  r=m.Registry();a='a'*32;b='b'*32
  with self.assertRaises(ValueError):r.start('bad')
  s=r.start(a);self.assertIsNone(r.request({'id':b,'action':'cancel'}));self.assertFalse(s.cancelled())
  with self.assertRaises(ValueError):r.start(b)
  s.progress(3,2,1,'fixture','running')
  v=r.request({'id':a,'action':'status'});self.assertEqual(v['completedSteps'],1);self.assertEqual(v['currentStep'],2)
  self.assertTrue(r.request({'id':a,'action':'cancel'})['cancelRequested'])
  with self.assertRaisesRegex(ValueError,'cancelled'):s.check()
  r.finish(s);self.assertIsNone(r.request({'id':a,'action':'status'}));t=r.start(b);r.finish(s);self.assertIs(r.active,t);r.finish(t)
 def test_communicate(self):
  command=[sys.executable,'-c','import sys;print(sys.stdin.read())']
  code,out=m.communicate(command,'科研',os.environ.copy(),lambda:False,5);self.assertEqual(code,0);self.assertEqual(out.strip(),'科研')
  with self.assertRaises(TimeoutError):m.communicate([sys.executable,'-c','import time;time.sleep(10)'],'',os.environ.copy(),lambda:False,.25)
  event=threading.Event();timer=threading.Timer(.3,event.set);timer.start()
  try:
   start=time.monotonic()
   with self.assertRaisesRegex(ValueError,'cancelled'):m.communicate([sys.executable,'-c','import time;time.sleep(10)'],'',os.environ.copy(),event.is_set,10)
   self.assertLess(time.monotonic()-start,3)
  finally:timer.cancel();timer.join()
  with self.assertRaisesRegex(ValueError,'cancelled'):m.communicate(command,'',os.environ.copy(),lambda:True,5)
 def test_output_budget(self):
  command=[sys.executable,'-c','import sys;sys.stdout.buffer.write(bytes(100001))']
  with self.assertRaisesRegex(ValueError,'result exceeds budget'):m.communicate(command,'',os.environ.copy(),lambda:False,5,100000)
  command=[sys.executable,'-c','import sys;sys.stdout.buffer.write(bytes(100000));sys.stdout.flush();sys.stdin.buffer.read()']
  code,out=m.communicate(command,'x'*200000,os.environ.copy(),lambda:False,5,100000)
  self.assertEqual((code,len(out)),(0,100000))
  command=[sys.executable,'-c','import sys;sys.stdout.buffer.write("科研".encode())']
  self.assertEqual(m.communicate(command,'',os.environ.copy(),lambda:False,5,6),(0,'科研'))
  with self.assertRaisesRegex(ValueError,'result exceeds budget'):m.communicate(command,'',os.environ.copy(),lambda:False,5,5)
  command=[sys.executable,'-c','import sys;sys.stdout.buffer.write(b"\\xff")']
  with self.assertRaises(UnicodeDecodeError):m.communicate(command,'',os.environ.copy(),lambda:False,5)
 @unittest.skipUnless(os.name=='posix','POSIX process-group isolation')
 def test_descendant_pipe_timeout_and_cancel(self):
  import tempfile
  with tempfile.TemporaryDirectory() as d:
   marker=pathlib.Path(d)/'spawned'
   command=[sys.executable,'-c','import subprocess,sys,pathlib; q=subprocess.Popen([sys.executable,"-c","import time;time.sleep(8)"]); pathlib.Path(sys.argv[1]).write_text(str(q.pid))',str(marker)]
   start=time.monotonic()
   with self.assertRaises(TimeoutError):m.communicate(command,'',os.environ.copy(),lambda:False,3)
   self.assertTrue(marker.exists(),'descendant must have started')
   self.assertLess(time.monotonic()-start,5)
   marker.unlink()
   start=time.monotonic()
   with self.assertRaisesRegex(ValueError,'cancelled'):m.communicate(command,'',os.environ.copy(),marker.exists,6)
   self.assertTrue(marker.exists())
   self.assertLess(time.monotonic()-start,5)
if __name__=='__main__':unittest.main()
