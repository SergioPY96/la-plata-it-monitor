// Repeat the prior design model with immutable input evidence. It does not
// enable those proposed cadences or exercise production/network/SQL.
const fs=require('node:fs'),path=require('node:path');
const previous=path.join(__dirname,'../near-realtime-design-20261125/simulate.cjs');
let source=fs.readFileSync(previous,'utf8');
source=source.replace("__dirname+'/CONTEXTO.json'","__dirname+'/../near-realtime-design-20261125/CONTEXTO.json'");
source=source.replace("__dirname+'/SIMULACIONES.json'","__dirname+'/DIMENSIONAMIENTO-REPETIDO.json'");
// Compile only this repository's deterministic offline model; no remote input.
const Module=require('node:module'),model=new Module(previous,module);model.filename=previous;model.paths=module.paths;model._compile(source,path.join(__dirname,'repeated-model.cjs'));
