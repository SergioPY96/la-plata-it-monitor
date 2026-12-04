const fs=require('fs'),path=require('path'),base=path.resolve(__dirname,'..');
let out='# Pruebas omitidas en las suites generales\n\nNo se contabilizan como aprobadas. Las suites generales se ejecutaron en Windows sin activar sus integraciones optativas de PostgreSQL/navegador/Linux. Los ensayos nativos específicos de este candidato están documentados por separado en INFORME.md y no equivalen a ejecutar todos estos casos históricos.\n';
for(const name of ['BACKEND','DESKTOP']){
 const b=fs.readFileSync(base+'/'+name+'.log'),s=b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8'),rows=s.split(/\r?\n/).filter(x=>/^ok .*# SKIP/.test(x));
 if(rows.length!==(name==='BACKEND'?42:4))throw Error('Unexpected skip inventory');
 out+='\n## '+name+' — '+rows.length+'\n\n';
 for(const row of rows)out+='- '+row.replace(/^ok \d+ - /,'').replace(/ # SKIP.*$/,'')+'. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.\n';
}
fs.writeFileSync(base+'/OMISIONES.md',out);
