const fs=require('node:fs'),path=require('node:path');
for(const name of ['INFORME.md','DESPLIEGUE-Y-REVERSION.md','COMPATIBILIDAD-ACTUALIZADOR.md']){
 const file=path.join(__dirname,name);let text=fs.readFileSync(file,'utf8');
 for(const [before,after] of [['la-plata-linux-phase11-20261125-r2','la-plata-linux-phase11-20261125-r3'],['6.5.42-monitoring-phase1.1-20261125-r2','6.5.42-monitoring-phase1.1-20261125-r3'],['6.5.42-phase1.1.20261125.2','6.5.42-phase1.1.20261125.3'],['b0c23f58263695ef5bed980216c838eb001368b90fc79d110c9534b205d7549a','692c6466af72daa37fdf17830c9e9b4918b4049cc0b5f8acac6aa707ef3fdb9f'],['7a943b7194a6b67277a76a2bba726474187d01107b141923cf19190c3bb0d66f','6d69e12c1bf7a3b4c37e1c3902d8d943023793a10a2886a9a2f06c0c6c7c1910']])text=text.replaceAll(before,after);
 if(name==='INFORME.md')text=text.replace('Runtime: `1ccfabe3f7fb986be172063c07a1172c66bb5f703ee8c5e9982b1b478f444559`','Runtime r3: `9c7c4d5714e3834426a8c2e1e669eebb88adf8c39d7cd42529941f4e84455c75`').replace('**496 aprobadas, cero fallos, 42 omitidas**','**497 aprobadas, cero fallos, 42 omitidas**');
 fs.writeFileSync(file,text);
}
