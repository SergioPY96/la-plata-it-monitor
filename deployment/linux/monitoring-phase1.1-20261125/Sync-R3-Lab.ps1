$ErrorActionPreference='Stop'
$projectRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
Push-Location $projectRoot
try {
    & node (Join-Path $PSScriptRoot 'lab-ssh.cjs') (Join-Path $PSScriptRoot 'sync-preflight-local.sh')
    if ($LASTEXITCODE -ne 0) { throw 'Laboratory still running or previous test failed' }
    $labDirectory=Join-Path $env:LOCALAPPDATA 'LaPlataMonitorLabs/phase11'
    $arguments=@('-P','22442','-i',(Join-Path $labDirectory 'lab-key'),'-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o',('UserKnownHostsFile='+(Join-Path $labDirectory 'known_hosts')))
    $files=@('backend/src/db/observability.js','backend/test/database-observability.test.js','backend/test/monitoring-phase1.integration.test.js','backend/test/monitoring-phase11.integration.test.js','backend/test/monitoring-phase11-load.integration.test.js','backend/test/helpers/phase11-load-worker.js','backend/test/channel-evidence.test.js','backend/test/discovery-streaming.test.js','backend/test/discovery-communication.test.js','backend/scripts/build-monitoring-phase11.cjs','backend/scripts/verify-phase11-succession.cjs','deployment/linux/phase11-review/RUNTIME-SUCCESSION.json','deployment/linux/phase11-review/RUNTIME-SUCCESSION-R2.json')
    foreach ($file in $files) {
        & scp @arguments (Join-Path $projectRoot $file) ('lab@127.0.0.1:/home/lab/project-v2/'+$file)
        if ($LASTEXITCODE -ne 0) { throw ('Transfer failed: '+$file) }
    }
    & node (Join-Path $PSScriptRoot 'lab-ssh.cjs') (Join-Path $PSScriptRoot 'version-local.sh')
    if ($LASTEXITCODE -ne 0) { throw 'Native source verification failed' }
} finally { Pop-Location }
