const fs=require('fs');let s=fs.readFileSync('deployment/linux/production-6537/test-native.cjs','utf8').replaceAll('6537','6538');const point=" fs.writeFileSync(path.join(out,'native-results.json')";s=s.replace(point,` await step('New Paraguay date and inclusive one-hour policy is active in Ubuntu and visible in native Windows',async()=>{
  await page.locator('#incidents-tab').click();await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');
  const help=await page.locator('#clock-monitor .help').first().innerText();assert.match(help,/1 hora/);assert.doesNotMatch(help,/30 s|2 min/);
  const date=stamp=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Asuncion',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(stamp));
  for(const r of overview.clock_verifications){assert.equal(r.clock_policy,'paraguay-date-3600-v2');assert.equal(r.interval_seconds,900);if(r.state!=='verified')continue;const mismatch=date(r.dvr_time)!==date(r.server_time);assert.equal(r.date_mismatch,mismatch);assert.equal(r.observed_level,mismatch||Math.abs(r.difference_seconds)>3600?'critical':'normal');if(r.alert_reason)assert.ok((await page.locator('[data-clock-device="'+r.device_id+'"]').innerText()).includes(r.alert_reason==='incorrect_date'?'Fecha incorrecta en Paraguay':'Desfase mayor a 1 hora'));}
  await page.locator('#clock-monitor').screenshot({path:path.join(out,'new-clock-policy.png')});
 });
`+point);fs.writeFileSync('deployment/linux/production-6538/test-native.cjs',s);
