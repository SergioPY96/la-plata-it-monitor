import unittest,copy
from snapshot_preservation import validate_snapshot
class Preservation(unittest.TestCase):
 def setUp(self):
  self.base={'public.checks':{'rows':1400000,'sha256':'a'},'public.device_credentials':{'rows':63,'sha256':'b'},'public.monitoring_audit':{'rows':63,'sha256':'c'}}
  self.current=copy.deepcopy(self.base);self.current['public.monitoring_audit']={'rows':66,'sha256':'d'};self.prefix=copy.deepcopy(self.base['public.monitoring_audit']);self.append={'rows':3,'sha256':'e'}
 def test_account_all_lifecycle_rows(self):
  self.assertEqual(validate_snapshot(self.base,self.current,self.prefix,self.append,True),self.base);self.assertEqual(self.current['public.monitoring_audit']['rows'],66)
 def test_changed_historical_content_rejected(self):
  self.prefix['sha256']='tamper'
  with self.assertRaisesRegex(ValueError,'historical_audit'):validate_snapshot(self.base,self.current,self.prefix,self.append,True)
 def test_deleted_historical_row_rejected(self):
  self.prefix['rows']=62
  with self.assertRaisesRegex(ValueError,'historical_audit'):validate_snapshot(self.base,self.current,self.prefix,self.append,True)
 def test_missing_table_rejected(self):
  del self.current['public.device_credentials']
  with self.assertRaisesRegex(ValueError,'table_set'):validate_snapshot(self.base,self.current,self.prefix,self.append,True)
 def test_unexpected_device_configuration_rejected(self):
  with self.assertRaisesRegex(ValueError,'unexpected_audit'):validate_snapshot(self.base,self.current,self.prefix,self.append,False)
 def test_omitted_new_row_rejected(self):
  self.append['rows']=2
  with self.assertRaisesRegex(ValueError,'fully_accounted'):validate_snapshot(self.base,self.current,self.prefix,self.append,True)
 def test_changed_ciphertext_rejected(self):
  self.current['public.device_credentials']['sha256']='tampered'
  with self.assertRaisesRegex(ValueError,'snapshot_table_changed'):validate_snapshot(self.base,self.current,self.prefix,self.append,True)
 def test_no_append_valid(self):self.assertEqual(validate_snapshot(self.base,self.base,self.prefix,{'rows':0,'sha256':'empty'},True),self.base)
if __name__=='__main__':unittest.main()
