param(
 [Parameter(Mandatory=$true)][ValidateSet('Before','After')][string]$Mode,
 [Parameter(Mandatory=$true)][Guid]$CaseId,
 [Parameter(Mandatory=$true)][string]$EvidenceDirectory
)
$ErrorActionPreference='Stop'
# Observational helper only: never reboots, installs tasks or touches authorizations.
$boot=(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('o')
$sha=[Security.Cryptography.SHA256]::Create()
try { $identity=[BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($CaseId.ToString()+':'+$env:COMPUTERNAME))).Replace('-','').ToLowerInvariant() } finally { $sha.Dispose() }
New-Item -ItemType Directory -Force -Path $EvidenceDirectory | Out-Null
$file=Join-Path $EvidenceDirectory ('boot-'+$CaseId.ToString()+'.json')
if($Mode -eq 'Before'){
 if(Test-Path -LiteralPath $file){throw 'Existing checkpoint: preserve it and use another case ID.'}
 $record=[ordered]@{caseId=$CaseId.ToString();machineHash=$identity;beforeBootUtc=$boot;recordedAtUtc=[DateTime]::UtcNow.ToString('o');actualRebootVerified=$false;status='pending_actual_reboot';credentialsCollected=$false}
 [IO.File]::WriteAllText($file,($record|ConvertTo-Json),[Text.UTF8Encoding]::new($false))
 $record|ConvertTo-Json -Compress
 exit 0
}
$prior=Get-Content -LiteralPath $file -Raw|ConvertFrom-Json
if($prior.caseId -ne $CaseId.ToString() -or $prior.machineHash -ne $identity){throw 'Case or machine mismatch. A second PC is a different test.'}
$changed=([DateTime]::Parse($boot) -gt [DateTime]::Parse($prior.beforeBootUtc))
$result=[ordered]@{caseId=$CaseId.ToString();machineHash=$identity;beforeBootUtc=$prior.beforeBootUtc;afterBootUtc=$boot;actualRebootVerified=$changed;status=$(if($changed){'boot_changed_authentication_still_requires_validation'}else{'pending_actual_reboot'});credentialsCollected=$false}
$result|ConvertTo-Json -Compress
if(-not $changed){exit 2}
# A changed boot alone does not approve DPAPI, auto login, TLS or revocation.
exit 0
