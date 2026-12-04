require('../commissioning-check.cjs').main().catch(()=>{console.error('Piloto bloqueado.');process.exitCode=1;});
