const test=require('node:test'),assert=require('node:assert/strict');
test('all 628 real observations replay without the old correlated-p95 rollback, retaining critical and sustained regressions',()=>{const r=require('./replay.cjs').analyze();assert.equal(r.samples,628);assert.equal(r.candidateFirstRollback,null);assert.equal(r.storedRows,552);});
