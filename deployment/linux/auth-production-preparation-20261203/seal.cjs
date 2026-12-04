// Review receipt only: not a deployment manifest or guardian attestation.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dir = __dirname;
const root = path.resolve(dir, '../../..');
const files = [
  'INFORME.md', 'APROVISIONAMIENTO.md', 'DESPLIEGUE-Y-REVERSIÓN.md',
  'review.cjs', 'seal.cjs', 'SOURCE-REVIEW.json', 'WINDOWS-READONLY.json',
  'LAB-RESULT.json', 'LAB-METRICS.json', 'LAB.log',
  'LAB-INITIAL-FAILURE.json', 'LAB-INITIAL-FAILURE.log',
  'lab/provision-model.mjs', 'lab/validation.test.mjs', 'lab/run.cjs'
];
const receipt = {
  type: 'offline-review-receipt', dateParaguay: '2026-12-03',
  productionContact: false, productionModified: false,
  productionInstallationApproved: false, legacyRetirementApproved: false,
  productionAuthPackage: null,
  newTests: { passed: 11, failed: 0, skipped: 0, platform: 'Windows / PostgreSQL 18.3' },
  reusedEvidence: ['design/category-history-20261203/REGRESSIONS.json'],
  files: files.map(file => ({file, sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, file))).digest('hex')}))
};
receipt.reusedEvidence = receipt.reusedEvidence.map(file => ({file, sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')}));
fs.writeFileSync(path.join(dir, 'DELIVERY.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify({sealed: receipt.files.length, installationApproved: false, productionModified: false}));
