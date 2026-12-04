"""Preserve every snapshot row, separately account for complete audit appends."""
def validate_snapshot(baseline,current,audit_prefix,audit_appended,only_lifecycle):
 if set(current)!=set(baseline):raise ValueError('table_set_changed')
 for name,expected in baseline.items():
  if name!='public.monitoring_audit' and current[name]!=expected:raise ValueError('snapshot_table_changed:'+name)
 if audit_prefix!=baseline['public.monitoring_audit']:raise ValueError('historical_audit_changed_or_deleted')
 if not only_lifecycle:raise ValueError('unexpected_audit_action')
 if audit_appended['rows']<0 or current['public.monitoring_audit']['rows']!=audit_prefix['rows']+audit_appended['rows']:raise ValueError('audit_rows_not_fully_accounted')
 result=dict(current);result['public.monitoring_audit']=audit_prefix
 return result
