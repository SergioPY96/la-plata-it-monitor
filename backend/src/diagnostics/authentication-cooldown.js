// Only real rejections create a deadline. Skipped attempts never extend it.
// The binding contains no plaintext secret and changes with credentials/target.
import {createHash} from 'node:crypto';
export async function authenticationBinding(client,deviceId,targetSignature){
  const row=(await client.query('SELECT xmin::text AS revision,created_at FROM device_credentials WHERE device_id=$1',[deviceId])).rows[0];
  return {key:createHash('sha256').update(JSON.stringify([targetSignature,row?.revision||null])).digest('hex'),created_at:row?.created_at||new Date(0)};
}
export async function authenticationCooldown(client,id,binding,signatures){
  const row=(await client.query(`SELECT c.id,c.finished_at+interval '15 minutes' AS until
    FROM checks c WHERE c.device_id=$1 AND c.finished_at>now()-interval '15 minutes'
      AND c.check_type IN('automatic_clock','automatic_isapi','manual_isapi')
      AND c.details->>'category'='authentication'
      AND c.details->>'reason' IS DISTINCT FROM 'authentication_cooldown'
      AND c.details->>'real_device_query' IS DISTINCT FROM 'false'
      AND (c.details->>'authentication_binding'=$2 OR
        (NOT(c.details ? 'authentication_binding') AND c.started_at >= $3
          AND c.details->>'target_signature'=ANY($4::text[])))
      AND NOT EXISTS(SELECT 1 FROM checks ok WHERE ok.device_id=c.device_id AND ok.finished_at>c.finished_at
        AND ok.check_type IN('automatic_clock','automatic_isapi','manual_isapi')
        AND (ok.details->>'authentication_binding'=$2 OR
          (NOT(ok.details ? 'authentication_binding') AND ok.started_at >= $3
            AND ok.details->>'target_signature'=ANY($4::text[])))
        AND (ok.details#>>'{device,authenticated}'='true' OR
          (ok.check_type='automatic_clock' AND ok.details->>'state'='verified'
            AND ok.details->>'authenticated_response'='true')))
    ORDER BY c.finished_at DESC,c.id DESC LIMIT 1`,[id,binding.key,binding.created_at,signatures])).rows[0];
  return row?{reason:'authentication_cooldown',blocked_until:new Date(row.until).toISOString(),source_check_id:row.id}:null;
}
