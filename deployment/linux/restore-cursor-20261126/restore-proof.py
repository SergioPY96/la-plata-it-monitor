#!/usr/bin/python3
"""Full, bounded comparison of two independent restores of ONE encrypted snapshot.

No table contents are read from the changing production database. COPY streams
are consumed in 64 KiB blocks; PostgreSQL sorts with bounded work_mem and spills
inside the disposable cluster. Plaintext rows never leave this process.
"""
import pathlib, os, stat, json, hashlib, subprocess, pwd, time, secrets
import shutil, datetime, sys, selectors, signal
P = pathlib.Path
ROOT = P('/var/lib/la-plata-it-monitor-pilot')
WORK = ROOT / 'monitoring-update-019-020'
ADMIN = P('/etc/la-plata-it-monitor-pilot/admin')
PG = '/usr/lib/postgresql/16/bin/'
ENV = {'PATH': '/usr/sbin:/usr/bin:/sbin:/bin', 'LANG': 'C.UTF-8',
       'PGOPTIONS': '-c timezone=UTC -c statement_timeout=240000 -c work_mem=4MB -c temp_file_limit=1048576'}

def ensure(ok, why):
    if not ok:
        raise RuntimeError(why)

def secure(p):
    for f in [p, *p.parents]:
        s = f.lstat()
        ensure(not stat.S_ISLNK(s.st_mode) and s.st_uid == 0 and not s.st_mode & 0o022, 'unprotected_path')

def digest(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def run(args, stdin=None, timeout=90, check=True):
    r = subprocess.run([str(x) for x in args], input=stdin, text=True,
                       capture_output=True, timeout=timeout, env=ENV)
    ensure(len(r.stdout) < 2 * 1024 * 1024, 'metadata_output_limit')
    if check:
        ensure(r.returncode == 0, 'restore_command_failed:' + P(args[0]).name)
    return r

def stream_digest(args, query, timeout=300):
    """Drain stdout/stderr without accumulating either; enforce a wall deadline."""
    child = subprocess.Popen([str(x) for x in args], stdin=subprocess.PIPE,
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                             env=ENV, start_new_session=True)
    selector = selectors.DefaultSelector()
    h = hashlib.sha256(); rows = size = 0
    try:
        child.stdin.write(query.encode()); child.stdin.close()
        for stream, kind in [(child.stdout, 'data'), (child.stderr, 'error')]:
            os.set_blocking(stream.fileno(), False)
            selector.register(stream, selectors.EVENT_READ, kind)
        deadline = time.monotonic() + timeout
        while selector.get_map():
            ensure(time.monotonic() < deadline, 'comparison_deadline_exceeded')
            for key, _ in selector.select(min(1, max(0, deadline - time.monotonic()))):
                block = os.read(key.fileobj.fileno(), 65536)
                if not block:
                    selector.unregister(key.fileobj)
                elif key.data == 'data':
                    h.update(block); size += len(block); rows += block.count(b'\n')
                # Never emit or retain stderr: a failing query can contain data.
        ensure(child.wait(timeout=max(.1, deadline - time.monotonic())) == 0, 'comparison_query_failed')
        return {'rows': rows, 'bytes': size, 'sha256': h.hexdigest()}
    finally:
        selector.close()
        if child.poll() is None:
            os.killpg(child.pid, signal.SIGKILL); child.wait(timeout=10)
        child.stdout.close(); child.stderr.close()

def quoted(s):
    return '"' + s.replace('"', '""') + '"'

def cursor_digest(args, query, timeout=1800, batch_rows=256):
    """One read-only server cursor; bounded FETCH results, no key values or OFFSET.

    JSON objects are single text lines; control markers cannot be JSON objects.
    Only a control line (<=64 bytes) is buffered. Large data lines are hashed in
    pieces. psql is separately memory-limited by its transient service.
    """
    child=subprocess.Popen([str(x) for x in args],stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=ENV,start_new_session=True)
    selector=selectors.DefaultSelector();h=hashlib.sha256();rows=size=batches=in_batch=0
    kind=None;marker=bytearray();complete=False;error_class='other';error_tail=b''
    def send(text):
        child.stdin.write(text.encode());child.stdin.flush()
    def fetch():send('FETCH FORWARD '+str(batch_rows)+' FROM lp_validation;\n\\echo __LP_BATCH__\n')
    try:
        for stream,label in [(child.stdout,'data'),(child.stderr,'error')]:
            os.set_blocking(stream.fileno(),False);selector.register(stream,selectors.EVENT_READ,label)
        send('BEGIN READ ONLY;\nSET LOCAL cursor_tuple_fraction=0.001;\n'
             'SET LOCAL enable_seqscan=off;\nSET LOCAL enable_sort=off;\n'
             'DECLARE lp_validation NO SCROLL CURSOR FOR '+query+';\n')
        fetch();deadline=time.monotonic()+timeout
        while selector.get_map():
            ensure(time.monotonic()<deadline,'cursor_comparison_deadline')
            for key,_ in selector.select(min(1,max(0,deadline-time.monotonic()))):
                block=os.read(key.fileobj.fileno(),65536)
                if not block:selector.unregister(key.fileobj);continue
                if key.data=='error':
                    error_tail=(error_tail+block)[-1024:]
                    for message,code in [(b'statement timeout','statement_timeout'),(b'temporary file size','temporary_file_limit'),
                                         (b'out of memory','out_of_memory'),(b'permission denied','permission_denied')]:
                        if message in error_tail:error_class=code
                    continue
                pos=0
                while pos<len(block):
                    if kind is None:
                        ensure(block[pos] in (123,95),'unexpected_cursor_output')
                        kind='row' if block[pos]==123 else 'marker';marker.clear()
                    end=block.find(b'\n',pos);stop=end+1 if end>=0 else len(block);part=block[pos:stop]
                    if kind=='row':
                        h.update(part);size+=len(part)
                        if end>=0:rows+=1;in_batch+=1
                    else:
                        marker.extend(part);ensure(len(marker)<=64,'cursor_marker_limit')
                        if end>=0:
                            control=bytes(marker).rstrip(b'\r\n')
                            if control==b'__LP_BATCH__':
                                ensure(in_batch<=batch_rows,'cursor_batch_exceeded');batches+=1
                                if in_batch:fetch()
                                else:send('CLOSE lp_validation;\nCOMMIT;\n\\echo __LP_DONE__\n')
                                in_batch=0
                            elif control==b'__LP_DONE__':
                                ensure(not complete,'duplicate_cursor_completion');complete=True;child.stdin.close()
                            else:raise RuntimeError('unknown_cursor_control')
                    if end>=0:kind=None
                    pos=stop
        code=child.wait(timeout=max(.1,deadline-time.monotonic()))
        ensure(code==0,'cursor_query_failed:'+error_class)
        ensure(complete and kind is None,'cursor_incomplete')
        return {'rows':rows,'bytes':size,'sha256':h.hexdigest(),'batches':batches,'batchRows':batch_rows}
    finally:
        selector.close()
        if child.poll() is None:os.killpg(child.pid,signal.SIGKILL);child.wait(timeout=10)
        if not child.stdin.closed:child.stdin.close()
        child.stdout.close();child.stderr.close()

def record(name, value):
    target = WORK / name
    ensure(not target.exists(), 'receipt_already_exists')
    tmp = WORK / (name + '.next')
    with tmp.open('x') as f:
        os.fchmod(f.fileno(), 0o600); json.dump(value, f, indent=2)
        f.write('\n'); f.flush(); os.fsync(f.fileno())
    os.replace(tmp, target)

def progress(phase):
    tmp=WORK/'RESTORE-PROGRESS.next'
    fd=os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_TRUNC|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'w') as f:
        json.dump({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'phase':phase},f)
        f.flush();os.fsync(f.fileno())
    os.replace(tmp,WORK/'RESTORE-PROGRESS.json')

def main():
    ensure(os.getuid() == 0 and sys.argv[1:] == ['--run'], 'explicit_root_restore_required')
    secure(WORK)
    before = json.loads((WORK / 'BEFORE.json').read_text())
    backup = P(before['backup']['file']); secure(backup)
    ensure(digest(backup) == before['backup']['sha256'], 'backup_checksum_mismatch')
    for name in ['backup-recipient.pem', 'backup-restore.key']:
        f = ADMIN / name; secure(f)
        ensure(not f.stat().st_mode & 0o077, 'backup_key_permissions')
    ensure(P(PG + 'postgres').exists(), 'postgres16_required')
    ensure(not (WORK / 'RESTORE-VERIFIED.json').exists(), 'restore_receipt_exists')
    ensure(run(['/usr/bin/systemctl', 'is-active', 'la-plata-it-monitor-pilot.service']).stdout.strip() == 'active', 'existing_backend_not_active')
    ensure(shutil.disk_usage(ROOT).free >= 24 * 1024**3, 'restore_requires_24gib_free_with_system_reserve')
    tag = secrets.token_hex(6); base = ROOT / ('restore-019020-batched-' + tag)
    account = pwd.getpwnam('postgres')
    base.mkdir(mode=0o700); os.chown(base, account.pw_uid, account.pw_gid)
    sock = base / 'socket'; sock.mkdir(mode=0o700); os.chown(sock, account.pw_uid, account.pw_gid)
    data = base / 'data'; unit = 'laplata-019020-restore-' + tag
    approval = ADMIN / 'host-approval.json'; secure(approval)
    device = json.loads(approval.read_text()).get('ioDevice', '')
    ensure(__import__('re').fullmatch(r'\d+:\d+', device), 'approved_io_device_invalid')
    io = '/dev/block/' + device; ensure(P(io).is_block_device(), 'approved_io_device_missing')
    props = ['--property=User=postgres', '--property=Group=postgres', '--property=PrivateNetwork=yes',
             '--property=NoNewPrivileges=yes', '--property=ProtectSystem=strict', '--property=ProtectHome=yes',
             '--property=MemoryMax=384M', '--property=MemorySwapMax=0', '--property=CPUQuota=25%',
             '--property=TasksMax=64', '--property=ReadWritePaths=' + str(base),
             '--property=InaccessiblePaths=/etc/la-plata-it-monitor-pilot /opt/la-plata-it-monitor-pilot /var/lib/postgresql',
             '--property=IOReadBandwidthMax=' + io + ' 10000000', '--property=IOWriteBandwidthMax=' + io + ' 5000000']
    started = False; report = None;clients=[]
    def args(db):
        return [PG+'psql', '-X', '-w', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', sock,
                '-p', '55429', '-U', 'lp_restore_6542', '-d', db]
    def sql(text, db='postgres'):
        return run(args(db), text, timeout=300).stdout.strip()
    def restore(db):
        ensure(shutil.disk_usage(ROOT).free >= 20 * 1024**3,'restore_free_space_reserve')
        progress('restore:'+db)
        sql('CREATE DATABASE ' + quoted(db))
        dec = res = None
        try:
            env = {**ENV, 'PGOPTIONS': '-c timezone=UTC'}
            dec = subprocess.Popen(['/usr/bin/openssl', 'cms', '-decrypt', '-binary', '-inform', 'DER',
                  '-in', str(backup), '-recip', str(ADMIN/'backup-recipient.pem'), '-inkey', str(ADMIN/'backup-restore.key')],
                  stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=env)
            res = subprocess.Popen([PG+'pg_restore', '-h', str(sock), '-p', '55429', '-U', 'lp_restore_6542',
                  '-d', db, '--single-transaction', '--exit-on-error', '--no-owner', '--no-privileges'],
                  stdin=dec.stdout, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env)
            dec.stdout.close()
            try:res.wait(timeout=1800)
            except subprocess.TimeoutExpired:raise RuntimeError('encrypted_restore_deadline:'+db+':1800s') from None
            dec.wait(timeout=30)
            ensure(res.returncode == 0 and dec.returncode == 0, 'encrypted_restore_pipeline_failed')
        finally:
            for child in [res, dec]:
                if child is not None and child.poll() is None:
                    child.kill(); child.wait(timeout=10)
    def fingerprint(db):
        tables = json.loads(sql("SELECT coalesce(json_agg(json_build_array(schemaname,tablename) ORDER BY schemaname,tablename),'[]') FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname NOT LIKE 'pg_toast%'", db))
        ensure(tables and len(tables) <= 256, 'unexpected_table_count')
        result = {}
        for schema, table in tables:
            name = quoted(schema)+'.'+quoted(table)
            # COPY text escapes embedded newlines: newline count == exact row count.
            # A primary-key scan avoids repeatedly sorting the entire JSON of
            # million-row histories. Composite keys preserve their catalog order.
            # Tables without a key retain a complete canonical row ordering.
            keys = json.loads(sql("SELECT coalesce(json_agg(a.attname ORDER BY k.pos),'[]') "
              "FROM pg_index i CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,pos) "
              "JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum "
              "WHERE i.indisprimary AND i.indrelid=to_regclass('"+name.replace("'","''")+"')",db))
            order = ','.join('t.'+quoted(k) for k in keys) if keys else 'to_jsonb(t)::text COLLATE "C"'
            query = 'SELECT to_jsonb(t)::text FROM '+name+' t ORDER BY '+order
            client_unit=unit+'-client-'+str(len(clients));clients.append(client_unit)
            client_props=['--property=User=postgres','--property=Group=postgres','--property=WorkingDirectory=/',
              '--property=PrivateNetwork=yes','--property=NoNewPrivileges=yes','--property=CapabilityBoundingSet=',
              '--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=MemoryMax=96M',
              '--property=MemorySwapMax=0','--property=CPUQuota=25%','--property=TasksMax=16',
              '--property=InaccessiblePaths=/etc/la-plata-it-monitor-pilot /opt/la-plata-it-monitor-pilot /var/lib/postgresql /run/postgresql']
            command=['/usr/bin/systemd-run','--quiet','--collect','--wait','--pipe','--unit='+client_unit,
              '--property=RuntimeMaxSec=1800',*client_props,'--setenv=PGOPTIONS='+ENV['PGOPTIONS'],
              '/usr/bin/stdbuf','-o0','-e0',*args(db)]
            progress('compare:'+db+':'+schema+'.'+table)
            try:row = cursor_digest(command,query)
            finally:run(['/usr/bin/systemctl','stop',client_unit+'.service'],timeout=30,check=False)
            ensure(row['rows'] == int(sql('SELECT count(*) FROM '+name, db)), 'stream_row_count_mismatch')
            row['ordering'] = 'primary_key' if keys else 'canonical_row'
            result[schema+'.'+table] = row
        catalog = """COPY (SELECT jsonb_build_array(n.nspname,c.relname,c.relkind,a.attnum,a.attname,
          format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid))::text
          FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
          LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
          WHERE n.nspname='public' AND a.attnum>0 AND NOT a.attisdropped
          ORDER BY c.relname COLLATE "C",a.attnum) TO STDOUT;"""
        result['$columns'] = stream_digest(args(db), catalog)
        for key, query in [('$constraints',"SELECT jsonb_build_array(conrelid::regclass::text,conname,pg_get_constraintdef(oid),convalidated)::text FROM pg_constraint WHERE connamespace='public'::regnamespace"),
                           ('$indexes',"SELECT jsonb_build_array(tablename,indexname,indexdef)::text FROM pg_indexes WHERE schemaname='public'"),
                           ('$functions',"SELECT jsonb_build_array(p.proname,pg_get_functiondef(p.oid))::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind IN ('f','p')")]:
            result[key] = stream_digest(args(db), 'COPY (SELECT row FROM ('+query+') q(row) ORDER BY row COLLATE "C") TO STDOUT;')
        sequences = json.loads(sql("SELECT coalesce(json_agg(json_build_array(schemaname,sequencename) ORDER BY sequencename),'[]') FROM pg_sequences WHERE schemaname='public'",db))
        for schema, seq in sequences:
            result['$sequence:'+schema+'.'+seq] = stream_digest(args(db), 'COPY (SELECT last_value,is_called FROM '+quoted(schema)+'.'+quoted(seq)+') TO STDOUT;')
        result['$large_objects'] = stream_digest(args(db), 'COPY (SELECT loid,pageno,encode(data,\'hex\') FROM pg_largeobject ORDER BY loid,pageno) TO STDOUT;')
        ensure(sql("SELECT count(*) FROM pg_constraint WHERE connamespace='public'::regnamespace AND NOT convalidated",db)=='0','unvalidated_restored_constraints')
        return result
    try:
        run(['/usr/bin/systemd-run','--quiet','--collect','--wait','--pipe','--unit='+unit+'-init','--property=RuntimeMaxSec=120',*props,PG+'initdb','-D',data,'-U','lp_restore_6542','--auth-local=trust','--auth-host=reject','--no-locale','--encoding=UTF8'],timeout=150)
        run(['/usr/bin/systemd-run','--quiet','--collect','--unit='+unit,'--property=RuntimeMaxSec=5400',*props,PG+'postgres','-D',data,'-c','listen_addresses=','-c','unix_socket_directories='+str(sock),'-c','unix_socket_permissions=0700','-p','55429','-c','shared_buffers=16MB','-c','max_connections=8','-c','autovacuum=off','-c','timezone=UTC']); started=True
        for _ in range(100):
            if run([PG+'pg_isready','-h',sock,'-p','55429','-U','lp_restore_6542'],check=False).returncode==0: break
            time.sleep(.2)
        identity=json.loads(sql("SELECT json_build_object('id',system_identifier::text,'dir',current_setting('data_directory'),'listen',current_setting('listen_addresses'),'port',current_setting('port')) FROM pg_control_system()"))
        ensure(identity['dir']==str(data) and identity['listen']=='' and identity['port']=='55429','independent_cluster_identity_failed')
        source_id=run(['/usr/sbin/runuser','-u','postgres','--',PG+'psql','-X','-w','-qAt','-d','laplata_monitor_pilot','-c','SELECT system_identifier::text FROM pg_control_system()']).stdout.strip()
        ensure(identity['id']!=source_id,'same_cluster_forbidden')
        fingerprints=[]; counts={}; timings={}
        for db in ['snapshot_reference','snapshot_restored']:
            at=time.monotonic(); restore(db)
            ledger=json.loads(sql("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db))
            ensure(ledger==before['settings']['migrations'] and len(ledger)==19,'restored_ledger_mismatch')
            progress('compare:'+db)
            fp=fingerprint(db); fingerprints.append(fp);timings[db]=round(time.monotonic()-at,3)
            counts={name:value['rows'] for name,value in fp.items() if not name.startswith('$')}
        ensure(fingerprints[0]==fingerprints[1],'snapshot_content_mismatch')
        ensure(digest(backup)==before['backup']['sha256'],'backup_changed_during_restore')
        h=hashlib.sha256(json.dumps(fingerprints[0],sort_keys=True).encode()).hexdigest()
        control=run(['/usr/bin/systemctl','show',unit+'.service','-p','ControlGroup','--value']).stdout.strip()
        cg=P('/sys/fs/cgroup'+control)
        resources={k:(cg/k).read_text().strip() for k in ['cpu.max','memory.max','memory.peak','memory.events','pids.max','io.max']}
        report={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'packageManifestSha256':before['packageManifestSha256'],
          'backupSha256':before['backup']['sha256'],'sourceDeploymentId':before['deployment']['id'],'restored':True,'isolated':True,
          'productionModified':False,'dataVerified':True,'sourceFingerprint':h,'restoredFingerprint':h,
          'fingerprintScope':'all_rows_all_user_tables_two_restores_of_same_encrypted_backup',
          'allRestoredTableCounts':counts,'tableFingerprints':fingerprints[0],'timingsSeconds':timings,
          'historyValidatedAgainstLive':False,'reference':'independent_restore_of_identical_backup',
          'streamBlockBytes':65536,'postgresWorkMem':'4MB','rowLimit':None,'sampling':False,
          'comparison':'read_only_cursor_fetch_256','comparisonClientMemoryMaxBytes':96*1024**2,
          'effectiveResources':resources,'restoreDeadlineSeconds':1800,'isolatedClusterLifetimeSeconds':5400,
          'temporaryAutovacuum':False,'productionPostgresConfigurationChanged':False,
          'postgresMajor':16,'independentSystemId':True,'tcpDisabled':True,'privateNetwork':True,
          'plaintextDumpWritten':False,'backendStartedInRestore':False,'dvrRequests':0,
          'limitations':'Proves complete repeatable restoration of this snapshot, not equality to a later live database.'}
    finally:
        for client in clients:run(['/usr/bin/systemctl','stop',client+'.service'],timeout=30,check=False)
        if started: run(['/usr/bin/systemctl','stop',unit+'.service'],timeout=45)
        ensure(not (data/'postmaster.pid').exists(),'restore_process_still_running')
        ensure(base.parent==ROOT and base.name=='restore-019020-batched-'+tag and base.resolve()==base and not base.is_symlink(),'cleanup_scope')
        shutil.rmtree(base)
    ensure(report is not None,'restore_not_verified')
    ensure(run(['/usr/bin/systemctl','is-active','la-plata-it-monitor-pilot.service']).stdout.strip()=='active','existing_backend_not_active_after_restore')
    report['temporaryClusterRemoved']=True;record('RESTORE-VERIFIED.json',report)
    progress('complete')
    print(json.dumps({'restored':True,'backupSha256':report['backupSha256'],'tableCount':len(counts),'rows':sum(counts.values()),'temporaryClusterRemoved':True,'backendStopped':False,'dvrRequests':0}),flush=True)

if __name__=='__main__':
    try: main()
    except Exception as error:
        print('Restauracion no acreditada: '+str(error),file=sys.stderr);sys.exit(1)
