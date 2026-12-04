$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression
$candidateStage=$PSScriptRoot
$candidateRoot=[IO.Path]::GetFullPath((Join-Path $candidateStage '../..'))
$candidatePaths=@('build.cjs','package-candidate.ps1','MIGRATION-POLICY.json','INFORME.md','OPERACION.md')
foreach($folder in @('backend','sql','test')) {
  $candidatePaths+=Get-ChildItem -LiteralPath (Join-Path $candidateStage $folder) -File -Recurse | ForEach-Object { $_.FullName.Substring($candidateStage.Length+1).Replace('\','/') }
}
$candidatePaths=@($candidatePaths | Sort-Object -Unique)
foreach($candidatePath in $candidatePaths) {
  if($candidatePath -match '(?i)(\.env|\.dpapi|\.pem|\.key|\.cms)$' -or $candidatePath.Contains('..')) { throw 'Unsafe candidate entry' }
}
$candidateTemp=Join-Path ([IO.Path]::GetTempPath()) ('laplata-auth-source-package-'+[guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($candidateTemp) | Out-Null
function Write-CandidateZip([string]$destination) {
  $stream=[IO.File]::Open($destination,[IO.FileMode]::CreateNew)
  try {
    $zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$true)
    try {
      foreach($candidatePath in $candidatePaths) {
        $entry=$zip.CreateEntry($candidatePath,[IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime=[DateTimeOffset]::new(2026,12,4,0,0,0,[TimeSpan]::Zero)
        $input=[IO.File]::OpenRead((Join-Path $candidateStage $candidatePath));$output=$entry.Open()
        try { $input.CopyTo($output) } finally { $output.Dispose();$input.Dispose() }
      }
    } finally { $zip.Dispose() }
  } finally { $stream.Dispose() }
}
$first=Join-Path $candidateTemp 'first.zip';$second=Join-Path $candidateTemp 'second.zip'
Write-CandidateZip $first
Write-CandidateZip $second
$firstHash=(Get-FileHash -LiteralPath $first -Algorithm SHA256).Hash.ToLowerInvariant()
if($firstHash -ne (Get-FileHash -LiteralPath $second -Algorithm SHA256).Hash.ToLowerInvariant()) { throw 'Candidate package is not reproducible' }
$artifact=Join-Path $candidateRoot 'artifacts/la-plata-auth-production-candidate-20261204-r1.zip'
if(Test-Path -LiteralPath $artifact) { throw 'Candidate artifact already exists; preserve it and select a new revision' }
[IO.File]::Copy($first,$artifact,$false)
$receipt=[ordered]@{version='auth-production-candidate-20261204-r1';kind='laboratory-source-only';productionInstallationApproved=$false;productionModified=$false;artifact=$artifact;sha256=$firstHash;bytes=(Get-Item -LiteralPath $artifact).Length;reproducibleTwoBuilds=$true;files=@($candidatePaths | ForEach-Object { [ordered]@{file=$_;sha256=(Get-FileHash -LiteralPath (Join-Path $candidateStage $_) -Algorithm SHA256).Hash.ToLowerInvariant()} })}
[IO.File]::WriteAllText((Join-Path $candidateStage 'CANDIDATE-PACKAGE.json'),($receipt|ConvertTo-Json -Depth 5)+[Environment]::NewLine,[Text.UTF8Encoding]::new($false))
Write-Output ($receipt|ConvertTo-Json -Depth 2)
