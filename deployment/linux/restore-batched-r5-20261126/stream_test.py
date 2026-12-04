import importlib.util, pathlib, sys, unittest, hashlib, tracemalloc, time
s=importlib.util.spec_from_file_location('proof',pathlib.Path(__file__).with_name('restore-proof.py'))
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)

class Streaming(unittest.TestCase):
 def test_full_volume_more_than_old_row_and_byte_limits(self):
  n=1200000;line=b'x'*79+b'\n';expected=hashlib.sha256()
  for _ in range(n):expected.update(line)
  code="import sys;sys.stdin.read();b=b'x'*79+b'\\n';[sys.stdout.buffer.write(b*1000) for _ in range(1200)]"
  tracemalloc.start()
  result=m.stream_digest([sys.executable,'-c',code],'',timeout=60)
  _,peak=tracemalloc.get_traced_memory();tracemalloc.stop()
  self.assertEqual(result,{'rows':n,'bytes':n*len(line),'sha256':expected.hexdigest()})
  self.assertLess(peak,2*1024*1024)
  print('FULL_STREAM rows=%s bytes=%s python_peak=%s'%(n,result['bytes'],peak),flush=True)
 def test_nonzero_exit_rejected_without_emitting_sensitive_stderr(self):
  with self.assertRaisesRegex(RuntimeError,'comparison_query_failed'):
   m.stream_digest([sys.executable,'-c',"import sys;sys.stdin.read();sys.stderr.write('SENSITIVE'*200000);sys.exit(1)"],'',5)
 def test_timeout_kills_process_group(self):
  start=time.monotonic()
  with self.assertRaisesRegex(RuntimeError,'comparison_deadline_exceeded'):
   m.stream_digest([sys.executable,'-c','import time;time.sleep(60)'],'',.2)
  self.assertLess(time.monotonic()-start,3)
 def test_empty_output_is_empty_not_missing_rows(self):
  self.assertEqual(m.stream_digest([sys.executable,'-c','import sys;sys.stdin.read()'],'',5),
                   {'rows':0,'bytes':0,'sha256':hashlib.sha256(b'').hexdigest()})
 def test_content_change_changes_fingerprint(self):
  values=[m.stream_digest([sys.executable,'-c',"import sys;sys.stdin.read();print("+repr(v)+")"],'',5) for v in ['a','b']]
  self.assertNotEqual(values[0]['sha256'],values[1]['sha256'])
if __name__=='__main__':unittest.main(verbosity=2)
