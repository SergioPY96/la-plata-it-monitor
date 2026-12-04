const fs=require('fs'),path=require('path'),zlib=require('zlib'),crypto=require('crypto'),root=path.resolve(__dirname,'../..');
let source=fs.readFileSync(path.join(root,'design/dev-reader-20261123/prepare-native.cjs'),'utf8');
source=source.replace("'reader-access.test.js','reader-postgres.integration.test.js'","'reader-access.test.js','reader-config.test.js','reader-postgres.integration.test.js'");
// Run the existing generator in this directory without changing the historical payload.
const Module=require('module'),m=new Module(__filename,module);m.filename=__filename;m.paths=Module._nodeModulePaths(__dirname);m._compile(source,__filename);
const file=path.join(__dirname,'NATIVE-PAYLOAD.json.gz'),payload=JSON.parse(zlib.gunzipSync(fs.readFileSync(file)));
payload.native=payload.native.replaceAll('dev-reader-native-','dev-reader-final-native-').replaceAll('dev-reader-test-','dev-reader-final-test-').replaceAll("out=ROOT/'dev-reader-validation-20261123'","out=ROOT/'dev-reader-final-validation-20261123'");
payload.native=payload.native.replace("  env={'PGHOST'", "  reader_file=base/'reader-root.json';reader_file.write_text('{\"version\":1}');os.chown(reader_file,0,account.pw_gid);os.chmod(reader_file,0o640);reader_hash=hashlib.sha256(reader_file.read_bytes()).hexdigest()\n  env={'TEST_READER_CONFIG_FILE':str(reader_file),'TEST_READER_CONFIG_SHA256':reader_hash,'PGHOST'");
if(!payload.native.includes("reader_file=base/'reader-root.json'"))throw Error('Native root fixture insertion failed');
fs.writeFileSync(file,zlib.gzipSync(JSON.stringify(payload)));fs.writeFileSync(path.join(__dirname,'native-tests.py'),payload.native);console.log('FINAL_SHA256='+crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
