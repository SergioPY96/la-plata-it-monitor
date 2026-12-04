import { InventoryError, recorder, deviceInput, channelInput } from './validation.js';
const columns=`d.id,d.name,d.device_type,d.manufacturer,d.model,host(d.ip_address) AS ip_address,
 d.port,d.protocol,d.channel_capacity,d.firmware_version,d.serial_number,d.enabled,
 d.lifecycle_status,d.retired_at,
 EXISTS(SELECT 1 FROM device_manual_isapi_targets t WHERE t.device_id=d.id AND t.revoked_at IS NULL
  AND t.branch_id=d.branch_id AND t.ip_address=d.ip_address AND t.port=d.port AND t.protocol=d.protocol
  AND d.lifecycle_status='active' AND d.adapter_key='hikvision_isapi' AND d.manufacturer ILIKE '%hikvision%') AS manual_isapi_enabled,
 (SELECT r.device_id FROM device_registrations r WHERE r.previous_device_id=d.id) AS replaced_by_device_id,
 (SELECT r.previous_device_id FROM device_registrations r WHERE r.device_id=d.id) AS previous_device_id,
 d.status AS last_recorded_status,d.last_checked_at,b.number AS branch_number,b.name AS branch_name`;
const select=`SELECT ${columns} FROM devices d JOIN branches b ON b.id=d.branch_id`;
const notFound=()=>new InventoryError(404,'Dispositivo o canal no encontrado.');
export async function transaction(database,work) {
  const client=await database.connect();
  try {await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(724103504)');const result=await work(client);await client.query('COMMIT');return result;}
  catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
  finally{client.release();}
}
export function createInventoryService(database) {
  async function find(client,deviceId,lock=false) {
    const {rows}=await client.query(`SELECT * FROM devices WHERE id=$1${lock?' FOR UPDATE':''}`,[deviceId]);
    if(!rows[0])throw notFound();return rows[0];
  }
  async function read(client,deviceId) {
    const {rows}=await client.query(`${select} WHERE d.id=$1`,[deviceId]);
    if(!rows[0])throw notFound();return {...rows[0],current_state:'unverified'};
  }
  async function branch(client,number) {
    const {rows}=await client.query('SELECT id FROM branches WHERE number=$1',[number]);
    if(!rows[0])throw new InventoryError(400,'La sucursal no está registrada.');return rows[0].id;
  }
  async function writeDevice(client,input,existing) {
    if(existing?.lifecycle_status==='replaced')throw new InventoryError(409,'El equipo reemplazado conserva su inventario histórico y no puede editarse.');
    const merged={...existing,...input};
    if(!recorder(merged.device_type)&&merged.channel_capacity!=null)throw new InventoryError(400,'Solo DVR/NVR admiten cantidad de canales.');
    const data={...input};
    if('branch_number'in data){data.branch_id=await branch(client,data.branch_number);delete data.branch_number;}
    if(existing&&['ip_address','port','protocol','device_type','manufacturer','branch_id'].some(k=>k in data&&String(data[k])!==String(existing[k])))data.enabled=false;
    const keys=Object.keys(data),values=Object.values(data);
    let result;
    if(existing)result=await client.query(`UPDATE devices SET ${keys.map((key,index)=>`${key}=$${index+1}`).join(',')} WHERE id=$${keys.length+1} RETURNING id`,[...values,existing.id]);
    else result=await client.query(`INSERT INTO devices(${keys.join(',')}) VALUES(${keys.map((_,index)=>'$'+(index+1)).join(',')}) RETURNING id`,values);
    return read(client,result.rows[0].id);
  }
  async function getChannels(deviceId) {
    const device=await find(database,deviceId);
    if(!recorder(device.device_type))throw new InventoryError(400,'El dispositivo no es DVR/NVR.');
    const {rows}=await database.query(`SELECT c.id,c.device_id,c.channel_number,c.name,c.camera_device_id,
      camera.name AS camera_name,c.video_state AS last_video_state,c.last_checked_at
      FROM dvr_channels c LEFT JOIN devices camera ON camera.id=c.camera_device_id
      WHERE c.device_id=$1 ORDER BY c.channel_number`,[deviceId]);
    return rows.map(row=>({...row,current_state:'unverified',observation_is_current:false}));
  }
  async function writeChannel(client,deviceId,input,channelId) {
    const device=await find(client,deviceId,true);
    if(device.lifecycle_status==='replaced')throw new InventoryError(409,'Los canales del equipo reemplazado son históricos.');
    if(!recorder(device.device_type))throw new InventoryError(400,'Solo DVR/NVR admiten canales.');
    let existing={};
    if(channelId){const result=await client.query('SELECT * FROM dvr_channels WHERE id=$1 AND device_id=$2 FOR UPDATE',[channelId,deviceId]);if(!result.rows[0])throw notFound();existing=result.rows[0];}
    const merged={...existing,...input};
    if(device.channel_capacity!=null&&merged.channel_number>device.channel_capacity)throw new InventoryError(400,'El canal supera la capacidad registrada del DVR.');
    if(merged.camera_device_id!=null){
      const camera=await find(client,merged.camera_device_id);
      if(camera.device_type!=='camera'||String(camera.branch_id)!==String(device.branch_id))throw new InventoryError(400,'La cámara debe pertenecer a la misma sucursal y ser de tipo cámara.');
    }
    const keys=Object.keys(input),values=Object.values(input);
    let result;
    if(channelId)result=await client.query(`UPDATE dvr_channels SET ${keys.map((key,index)=>`${key}=$${index+1}`).join(',')} WHERE id=$${keys.length+1} AND device_id=$${keys.length+2} RETURNING id`,[...values,channelId,deviceId]);
    else result=await client.query(`INSERT INTO dvr_channels(device_id,branch_id,recorder_type,${keys.join(',')}) VALUES($1,$2,$3,${keys.map((_,index)=>'$'+(index+4)).join(',')}) RETURNING id`,[device.id,device.branch_id,device.device_type,...values]);
    return result.rows[0].id;
  }
  return {
    async list({branch_number,device_type,limit=100,offset=0}={}) {
      const values=[],conditions=[];
      if(branch_number!==undefined){values.push(branch_number);conditions.push(`b.number=$${values.length}`);}
      if(device_type!==undefined){values.push(device_type);conditions.push(`d.device_type=$${values.length}`);}
      const where=conditions.length?' WHERE '+conditions.join(' AND '):'';
      const count=await database.query(`SELECT count(*)::int AS total FROM devices d JOIN branches b ON b.id=d.branch_id${where}`,values);
      const result=await database.query(`${select}${where} ORDER BY b.number,d.name,d.id LIMIT $${values.length+1} OFFSET $${values.length+2}`,[...values,limit,offset]);
      return {devices:result.rows.map(row=>({...row,current_state:'unverified'})),total:count.rows[0].total,limit,offset};
    },
    get:deviceId=>read(database,deviceId),
    create:input=>transaction(database,client=>writeDevice(client,deviceInput(input))),
    update:(deviceId,input)=>transaction(database,async client=>writeDevice(client,deviceInput(input,true),await find(client,deviceId,true))),
    channels:getChannels,
    async saveChannel(deviceId,input,channelId){
      const savedId=await transaction(database,client=>writeChannel(client,deviceId,channelInput(input,!!channelId),channelId));
      return (await getChannels(deviceId)).find(channel=>String(channel.id)===String(savedId));
    },
    registerBranches:()=>transaction(database,async client=>{
      const created=await client.query(`INSERT INTO branches(number,name,enabled)
        SELECT n,'Sucursal '||lpad(n::text,2,'0'),false FROM generate_series(1,65) n
        ON CONFLICT(number) DO NOTHING RETURNING number`);
      return {created_count:created.rows.length,total:Number((await client.query('SELECT count(*)::int total FROM branches')).rows[0].total),notice:'Solo inventario de sucursales. No se crearon equipos ni se habilitó monitoreo.'};
    }),
    seedPilots:()=>transaction(database,async client=>{
      const pilots=[{number:35,model:'DS-7104HGHI-F1',ip:'172.168.135.8'},{number:65,model:'DS-7104HGHI-M1/T',ip:'172.168.165.8'}];
      const devices=[];
      for(const pilot of pilots){
        const branchResult=await client.query('SELECT id,enabled FROM branches WHERE number=$1 FOR UPDATE',[pilot.number]);
        const b=branchResult.rows[0];
        if(!b||b.enabled)throw new InventoryError(409,'Las sucursales piloto deben existir y permanecer deshabilitadas.');
        const found=await client.query('SELECT * FROM devices WHERE branch_id=$1 AND ip_address=$2::inet AND lifecycle_status=$3 FOR UPDATE',[b.id,pilot.ip,'active']);
        let device=found.rows[0];
        if(device){
          if(device.device_type!=='dvr'||device.manufacturer!=='Hikvision'||device.model!==pilot.model||device.channel_capacity!==4||device.enabled)throw new InventoryError(409,'Un equipo existente no coincide con el piloto. No se modificó el inventario.');
        }else{
          const created=await client.query(`INSERT INTO devices(branch_id,name,device_type,manufacturer,model,ip_address,channel_capacity)
            VALUES($1,$2,'dvr','Hikvision',$3,$4,4) RETURNING *`,[b.id,`DVR Sucursal ${pilot.number}`,pilot.model,pilot.ip]);device=created.rows[0];
        }
        for(let number=1;number<=4;number++)await client.query(`INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number)
          VALUES($1,$2,'dvr',$3) ON CONFLICT(device_id,channel_number) DO NOTHING`,[device.id,b.id,number]);
        devices.push(await read(client,device.id));
      }
      return {devices,notice:'Pilotos registrados sin modificar datos existentes ni contactar equipos.'};
    })
  };
}
