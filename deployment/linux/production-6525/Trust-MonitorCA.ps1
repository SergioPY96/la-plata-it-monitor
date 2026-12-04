# Instala solamente la CA PUBLICA verificada en el usuario actual; sin claves ni bypass TLS.
[CmdletBinding(SupportsShouldProcess=$true)]
param([Parameter(Mandatory=$true)][string]$CertificateFile)
$ErrorActionPreference='Stop'
$expectedSha256='bd27f86b218605a23a48d9a78f7c0af537b63ff32570989d0ed5f1c38a550ebd'
$resolved=(Resolve-Path -LiteralPath $CertificateFile).Path
if((Get-FileHash -LiteralPath $resolved -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expectedSha256){throw 'La CA no coincide con la huella aprobada.'}
$cert=[Security.Cryptography.X509Certificates.X509Certificate2]::new($resolved)
if($cert.HasPrivateKey -or $cert.Subject -ne $cert.Issuer -or $cert.NotAfter -le (Get-Date)){throw 'Certificado publico de CA invalido.'}
$basic=$cert.Extensions | Where-Object {$_.Oid.Value -eq '2.5.29.19'}
if(-not $basic.CertificateAuthority){throw 'El certificado no es una CA.'}
$storePath='Cert:\CurrentUser\Root\'+$cert.Thumbprint
$existed=Test-Path -LiteralPath $storePath
if(-not $existed -and $PSCmdlet.ShouldProcess('CurrentUser Root','Confiar en la CA interna de La Plata IT Monitor')){Import-Certificate -FilePath $resolved -CertStoreLocation 'Cert:\CurrentUser\Root' | Out-Null}
[pscustomobject]@{Sha256=$expectedSha256;Thumbprint=$cert.Thumbprint;Store='CurrentUser\Root';AlreadyPresent=$existed;PrivateKeyIncluded=$false;Installed=(Test-Path -LiteralPath $storePath)}
