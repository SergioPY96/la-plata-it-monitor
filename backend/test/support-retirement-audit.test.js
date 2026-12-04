import test from 'node:test';
import assert from 'node:assert/strict';
import audit from '../../deployment/linux/retiro-soporte/audit-readonly-659.cjs';

test('audit omits passwords, query parameters and unrelated environment values',()=>{
 const summary=audit.envSummary({DATABASE_URL:'postgresql://support_role:SECRET_PASSWORD@127.0.0.1:5432/support_test?password=SECRET_QUERY',AES_KEY:'SECRET_AES',ADMIN_TOKEN:'SECRET_TOKEN',SMTP_PASSWORD:'SECRET_MAIL'},'fixture','/srv/support');
 assert.deepEqual(summary.databases,[{name:'support_test',key:'DATABASE_URL'}]);
 assert.equal(summary.database_roles[0].name,'support_role');
 assert.equal(summary.postgres_hosts[0].kind,'loopback');
 assert.ok(summary.configuration_categories.includes('mail'));
 assert.doesNotMatch(JSON.stringify(summary),/SECRET_|postgresql:\/\//);
});
test('audit parses dotenv as data without expanding commands or variables',()=>{
 const env=audit.dotenv('DB_NAME=support_test\nDB_PASSWORD="SECRET"\nUPLOAD_DIR=$(command)\nSMTP_HOST=private.example');
 const summary=audit.envSummary(env,'fixture','/srv/support');
 assert.equal(summary.databases[0].name,'support_test');
 assert.deepEqual(summary.storage_paths,[]);
 assert.doesNotMatch(JSON.stringify(summary),/SECRET|private\.example|command/);
});
test('audit strips proxy credentials and URI from endpoint metadata',()=>{
 const result=audit.endpoint('https://user:SECRET@private.example:8443/private?token=SECRET');
 assert.equal(result.port,8443);assert.equal(result.kind,'other');
 assert.doesNotMatch(JSON.stringify(result),/SECRET|user|private/);
 assert.deepEqual(audit.endpoint('http://$dynamic'),{dynamic:true});
});
test('audit rejects unsafe identifiers and records malformed database URLs safely',()=>{
 assert.equal(audit.id("db';DROP DATABASE anything;--"),null);
 assert.equal(audit.id('support_test'),'support_test');
 const result=audit.envSummary({DATABASE_URL:'SECRET_MALFORMED'},'fixture','/srv/support');
 assert.deepEqual(result.configuration_categories,['database_url_unparsed']);
 assert.doesNotMatch(JSON.stringify(result),/SECRET/);
});
test('nginx tokenizer respects comments, quoted paths and block boundaries',()=>{
 assert.deepEqual(audit.tokens('server { # comment\n root "/srv/ticket web"; }'),['server','{','root','/srv/ticket web',';','}']);
});