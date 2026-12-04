param([ValidateSet('Protect','Unprotect')][string]$Mode)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$value=[Console]::In.ReadToEnd()
if($value.Length -gt 32768){throw 'Lab secret limit'}
$entropy=[Text.Encoding]::UTF8.GetBytes('LaPlataAuthDevFixture-v1')
if($Mode -eq 'Protect'){
 $bytes=[Text.Encoding]::UTF8.GetBytes($value)
 try{$sealed=[Security.Cryptography.ProtectedData]::Protect($bytes,$entropy,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::Write([Convert]::ToBase64String($sealed))}finally{[Array]::Clear($bytes,0,$bytes.Length)}
}else{
 $bytes=[Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($value),$entropy,[Security.Cryptography.DataProtectionScope]::CurrentUser)
 try{[Console]::Write([Text.Encoding]::UTF8.GetString($bytes))}finally{[Array]::Clear($bytes,0,$bytes.Length)}
}
