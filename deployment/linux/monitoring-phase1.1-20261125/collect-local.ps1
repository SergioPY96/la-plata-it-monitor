$ErrorActionPreference = 'Stop'
$labDirectory = Join-Path $env:LOCALAPPDATA 'LaPlataMonitorLabs/phase11'
$destination = $PSScriptRoot
$scpArguments = @('-P','22442','-i',(Join-Path $labDirectory 'lab-key'),'-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o',('UserKnownHostsFile='+(Join-Path $labDirectory 'known_hosts')))
# Explicit local-emulator allowlist: no backups, keys, profiles or credentials.
$names = @('ENVIRONMENT.txt','MIGRATION-UBUNTU-FINAL.log','MIGRATION-020.json','MIGRATION-EXPANDED-UBUNTU.log','BACKEND-UBUNTU.log','BACKEND-UBUNTU-PARALLEL.log','BACKEND-UBUNTU-R3-CRITICAL.log','LOAD-UBUNTU.log','NATIVE-LOAD.json','READER-PROOF-UBUNTU.log','SUPPLEMENT-UBUNTU.log','PACKAGE-NATIVE.json','PACKAGE-NATIVE-TEST.log')
foreach ($name in $names) {
    & scp @scpArguments ('lab@127.0.0.1:/home/lab/results/' + $name) (Join-Path $destination $name)
    if ($LASTEXITCODE -ne 0) { Write-Host ('Resultado aún no disponible: ' + $name) }
}
& scp @scpArguments 'lab@127.0.0.1:/home/lab/results/expanded/MIGRATION-020.json' (Join-Path $destination 'MIGRATION-020-EXPANDED.json')
