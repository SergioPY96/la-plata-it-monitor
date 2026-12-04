function New-LabCertificate {
 param([Parameter(Mandatory)][string]$PrivateRoot)
 if(!(Test-Path -LiteralPath $PrivateRoot -PathType Container) -or (Test-Path -LiteralPath (Join-Path $PrivateRoot 'server-cert.pem')) -or (Test-Path -LiteralPath (Join-Path $PrivateRoot 'server-key.pem'))){throw 'Directorio privado nuevo requerido; no se reemplazan certificados.'}
# Certificado exclusivamente en memoria/archivos; no se agrega al almacén de confianza.
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Security.Cryptography;
public static class Lab652Pem {
 static byte[] Wrap(byte tag, byte[] data) { var v=new List<byte>();v.Add(tag);if(data.Length<128)v.Add((byte)data.Length);else {var b=new List<byte>();int n=data.Length;while(n>0){b.Insert(0,(byte)n);n>>=8;}v.Add((byte)(128+b.Count));v.AddRange(b);}v.AddRange(data);return v.ToArray(); }
 static byte[] Integer(byte[] data) {int i=0;while(i<data.Length-1&&data[i]==0)i++;var b=new List<byte>();if((data[i]&128)!=0)b.Add(0);for(;i<data.Length;i++)b.Add(data[i]);return Wrap(2,b.ToArray());}
 public static byte[] Export(RSAParameters p){var b=new List<byte>();foreach(var x in new byte[][]{new byte[]{0},p.Modulus,p.Exponent,p.D,p.P,p.Q,p.DP,p.DQ,p.InverseQ})b.AddRange(Integer(x));return Wrap(48,b.ToArray());}
 public static string Pem(string label,byte[] bytes){string s=Convert.ToBase64String(bytes);var b=new System.Text.StringBuilder();b.AppendLine("-----BEGIN "+label+"-----");for(int i=0;i<s.Length;i+=64)b.AppendLine(s.Substring(i,Math.Min(64,s.Length-i)));b.AppendLine("-----END "+label+"-----");return b.ToString();}
}
"@
$rsa=[Security.Cryptography.RSACng]::new(2048)
if($rsa -is [Security.Cryptography.RSACryptoServiceProvider]){$rsa.PersistKeyInCsp=$false}
try{
 $request=[Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost,OU=LaPlataLab652',$rsa,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
 $san=[Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new();$san.AddDnsName('localhost');$san.AddIpAddress([Net.IPAddress]::Parse('127.0.0.1'));$request.CertificateExtensions.Add($san.Build())
 $cert=$request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-5),[DateTimeOffset]::UtcNow.AddDays(30))
 [IO.File]::WriteAllText((Join-Path $PrivateRoot 'server-cert.pem'),[Lab652Pem]::Pem('CERTIFICATE',$cert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Cert)),[Text.UTF8Encoding]::new($false))
 [IO.File]::WriteAllText((Join-Path $PrivateRoot 'server-key.pem'),[Lab652Pem]::Pem('RSA PRIVATE KEY',[Lab652Pem]::Export($rsa.ExportParameters($true))),[Text.UTF8Encoding]::new($false))
 $cert.Dispose()
}finally{$rsa.Dispose()}

}
Export-ModuleMember -Function New-LabCertificate
