import { createPool } from '../src/db/pool.js';
import { createInventoryService } from '../src/inventory/service.js';
if(process.argv.length!==3||process.argv[2]!=='--apply-pilots'){
  console.error('Operación explícita requerida: npm run inventory:pilots -- --apply-pilots');process.exitCode=1;
}else{
  const pool=createPool();
  try{
    const result=await createInventoryService(pool).seedPilots();
    console.log(JSON.stringify(result,null,2));
  }catch{console.error('No se registraron los pilotos. Verifique migraciones, sucursales deshabilitadas y posibles conflictos.');process.exitCode=1;}
  finally{await pool.end();}
}
