import test from 'node:test';
import assert from 'node:assert/strict';
import runner from '../scripts/test-replacement.cjs';
test('el ejecutor de reemplazo rechaza bases operativas, predeterminadas y nombres arbitrarios',()=>{
 for(const name of ['laplata_it_monitor','la_plata_it_monitor','postgres','template1','test','laplata_it_monitor_test_514_existing','laplata_it_monitor_test_514_abcdefabcdef;DROP DATABASE postgres',null,undefined])assert.throws(()=>runner.assertTestDatabase(name));
 assert.equal(runner.assertTestDatabase('laplata_it_monitor_test_514_abcdef123456'),'laplata_it_monitor_test_514_abcdef123456');
});