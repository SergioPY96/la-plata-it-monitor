import importlib.util,pathlib,sys,unittest,hashlib,tracemalloc,json
s=importlib.util.spec_from_file_location('proof',pathlib.Path(__file__).with_name('restore-proof.py'))
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
FAKE=r'''
import sys,json
remaining=int(sys.argv[1]);row=b'{"v":"'+b'x'*1016+b'"}\n'
for line in sys.stdin:
 if line.startswith('FETCH FORWARD '):
  take=min(remaining,int(line.split()[2]));remaining-=take
  sys.stdout.buffer.write(row*take);sys.stdout.buffer.flush()
 elif line.startswith('\\echo '):print(line[6:].strip(),flush=True)
'''
class Cursor(unittest.TestCase):
 def test_full_gigabyte_in_bounded_batches(self):
  n=1200000;row=b'{"v":"'+b'x'*1016+b'"}\n';expected=hashlib.sha256()
  for _ in range(n):expected.update(row)
  tracemalloc.start();r=m.cursor_digest([sys.executable,'-u','-c',FAKE,str(n)],'SELECT fixture',timeout=120)
  _,peak=tracemalloc.get_traced_memory();tracemalloc.stop()
  self.assertEqual(r['rows'],n);self.assertEqual(r['sha256'],expected.hexdigest())
  self.assertEqual(r['batches'],(n+255)//256+1);self.assertLess(peak,2*1024**2)
  print(json.dumps({'cursorRows':n,'cursorBytes':r['bytes'],'pythonAllocationPeak':peak}),flush=True)
 def test_empty_table_is_verified_empty(self):
  r=m.cursor_digest([sys.executable,'-u','-c',FAKE,'0'],'SELECT empty',timeout=5)
  self.assertEqual(r['rows'],0);self.assertEqual(r['sha256'],hashlib.sha256(b'').hexdigest())
 def test_missing_completion_is_rejected(self):
  with self.assertRaisesRegex(RuntimeError,'cursor_incomplete'):
   m.cursor_digest([sys.executable,'-u','-c','pass'],'SELECT ignored',timeout=5)
 def test_stalled_cursor_is_killed(self):
  with self.assertRaisesRegex(RuntimeError,'cursor_comparison_deadline'):
   m.cursor_digest([sys.executable,'-u','-c','import time;time.sleep(60)'],'SELECT ignored',timeout=.2)
if __name__=='__main__':unittest.main(verbosity=2)
