$ErrorActionPreference = 'Stop'
$base = 'https://10.0.111.140:9443'
$cases = @(
    @{ Origin='http://tauri.localhost'; Method='GET'; Expected=200 },
    @{ Origin='https://tauri.localhost'; Method='GET'; Expected=200 },
    @{ Origin='http://127.0.0.1:1430'; Method='GET'; Expected=200 },
    @{ Origin='http://127.0.0.1:1431'; Method='GET'; Expected=403 },
    @{ Origin='http://localhost:1430'; Method='GET'; Expected=403 },
    @{ Origin='https://unauthorized.example'; Method='GET'; Expected=403 },
    @{ Origin='http://127.0.0.1:1430'; Method='OPTIONS'; Requested='GET'; Expected=204 },
    @{ Origin='http://127.0.0.1:1430'; Method='OPTIONS'; Requested='POST'; Expected=403 }
)
$results = foreach ($case in $cases) {
    $headers = @{ Origin=$case.Origin }
    if ($case.Requested) { $headers['Access-Control-Request-Method']=$case.Requested }
    $status = 0
    try { $response=Invoke-WebRequest -UseBasicParsing -Uri "$base/api/health" -Method $case.Method -Headers $headers -TimeoutSec 15; $status=[int]$response.StatusCode }
    catch { if ($_.Exception.Response) { $status=[int]$_.Exception.Response.StatusCode } else { throw } }
    if ($status -ne $case.Expected) { throw "Origin validation failed: $($case.Origin), $($case.Method), HTTP $status" }
    [pscustomobject]@{Origin=$case.Origin;Method=$case.Method;Requested=$case.Requested;Status=$status;Passed=$true}
}
$results | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $PSScriptRoot 'UBUNTU-ORIGINS-AFTER.json')
$results | Format-Table
