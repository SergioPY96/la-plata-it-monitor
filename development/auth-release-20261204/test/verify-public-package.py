"""Read the final tar without extracting or executing any payload."""
import hashlib, json, pathlib, re, tarfile

base = pathlib.Path(__file__).resolve().parent.parent
archive = base / 'la-plata-auth-020-021-lab-r11.tar'
repeat = base / 'la-plata-auth-020-021-lab-r11.repro.tar'
def sha(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()
expected = '9845b191d383433649c31d33f8012ec9a99b1131f2e7ad8eed5ed50ae2ec65e2'
assert sha(archive) == sha(repeat) == expected
with tarfile.open(archive) as t:
    members = t.getmembers()
    names = [m.name for m in members]
    assert len(names) == len(set(names))
    assert all(m.isfile() and m.uid == 0 and m.gid == 0 and m.mtime == 0
               and not m.name.startswith('/') and '..' not in pathlib.PurePosixPath(m.name).parts
               and m.mode == 0o644 and m.size <= 32*1024*1024 for m in members)
    raw = t.extractfile('MANIFEST.json').read()
    pin = hashlib.sha256(raw).hexdigest()
    assert pin == '49f8ec6c67a41f6b09b5aa4e33225dfa15808acd25a78ec5195303ea8a423d79'
    manifest = json.loads(raw)
    assert manifest['productionApproved'] is False
    assert manifest['sourceSchema'] == 20 and manifest['targetSchema'] == 21
    assert set(names) == {'MANIFEST.json'} | {r['file'] for r in manifest['files']}
    for row in manifest['files']:
        data = t.extractfile(row['file']).read()
        assert hashlib.sha256(data).hexdigest() == row['sha256']
        assert not re.search(rb'-----BEGIN (?:RSA |EC |DSA |ENCRYPTED |OPENSSH )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]{64,}-----END (?:RSA |EC |DSA |ENCRYPTED |OPENSSH )?PRIVATE KEY-----', data)
result = dict(passed=True, files=len(names), archiveSha256=expected,
              manifestSha256=pin, reproducible=True, privatePemBlocks=False,
              extractionPerformed=False, productionApproved=False)
(base / 'PUBLIC-PACKAGE-VERIFIED.json').write_text(json.dumps(result, indent=2)+'\n', encoding='utf-8')
print(json.dumps(result))
