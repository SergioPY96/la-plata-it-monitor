using System;
using System.Runtime.InteropServices;
public class MonitorWinHttpProbe {
 [DllImport("winhttp.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr WinHttpOpen(string agent,uint access,string proxy,string bypass,uint flags);
 [DllImport("winhttp.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr WinHttpConnect(IntPtr session,string host,ushort port,uint reserved);
 [DllImport("winhttp.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr WinHttpOpenRequest(IntPtr connection,string verb,string path,string version,string referer,IntPtr types,uint flags);
 [DllImport("winhttp.dll",SetLastError=true)] static extern bool WinHttpSetTimeouts(IntPtr handle,int resolve,int connect,int send,int receive);
 [DllImport("winhttp.dll",SetLastError=true)] static extern bool WinHttpSetOption(IntPtr handle,uint option,ref uint value,uint size);
 [DllImport("winhttp.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool WinHttpSendRequest(IntPtr request,string headers,uint length,IntPtr data,uint size,uint total,UIntPtr context);
 [DllImport("winhttp.dll",SetLastError=true)] static extern bool WinHttpReceiveResponse(IntPtr request,IntPtr reserved);
 [DllImport("winhttp.dll",SetLastError=true)] static extern bool WinHttpQueryHeaders(IntPtr request,uint level,IntPtr name,ref uint value,ref uint length,IntPtr index);
 [DllImport("winhttp.dll")] static extern bool WinHttpCloseHandle(IntPtr handle);
 [DllImport("winhttp.dll",SetLastError=true)] static extern bool WinHttpQueryOption(IntPtr handle,uint option,ref IntPtr value,ref uint length);
 [DllImport("crypt32.dll")] static extern bool CertFreeCertificateContext(IntPtr cert);
 [UnmanagedFunctionPointer(CallingConvention.Winapi)] delegate void Callback(IntPtr h,UIntPtr ctx,uint status,IntPtr info,uint length);
 [DllImport("winhttp.dll",SetLastError=true)] static extern IntPtr WinHttpSetStatusCallback(IntPtr request,Callback callback,uint flags,UIntPtr reserved);
 public class Result { public string Path; public bool RevocationExplicit; public string Phase; public int Win32Error; public uint SecureFlags; public uint HttpStatus; public bool HasCrlDistributionPoints; public bool HasAuthorityInfoAccess; public string CertificateExpiryUtc; public string CertificateSha256; }
 public static Result Get(string path,bool revocation) {
  var result=new Result {Path=path,RevocationExplicit=revocation};IntPtr session=IntPtr.Zero,connection=IntPtr.Zero,request=IntPtr.Zero;
  Callback callback=(h,ctx,status,info,length)=>{if(status==0x10000&&length>=4)result.SecureFlags=(uint)Marshal.ReadInt32(info);};
  try {result.Phase="open";session=WinHttpOpen("LaPlataITMonitor-ReadOnly-Diagnostic",1,null,null,0);if(session==IntPtr.Zero)throw new Exception();
   WinHttpSetTimeouts(session,3000,5000,5000,5000);uint tls=0x2800;if(!WinHttpSetOption(session,84,ref tls,4)){tls=0x800;if(!WinHttpSetOption(session,84,ref tls,4))throw new Exception();}
   result.Phase="connect";connection=WinHttpConnect(session,"10.0.111.140",9443,0);if(connection==IntPtr.Zero)throw new Exception();
   request=WinHttpOpenRequest(connection,"GET",path,null,null,IntPtr.Zero,0x800000);if(request==IntPtr.Zero)throw new Exception();uint redirect=0;if(!WinHttpSetOption(request,88,ref redirect,4))throw new Exception();WinHttpSetStatusCallback(request,callback,0x10000,UIntPtr.Zero);
   if(revocation){uint feature=1;result.Phase="enable_revocation";if(!WinHttpSetOption(request,79,ref feature,4))throw new Exception();}
   result.Phase="send";if(!WinHttpSendRequest(request,null,0,IntPtr.Zero,0,0,UIntPtr.Zero))throw new Exception();result.Phase="receive";if(!WinHttpReceiveResponse(request,IntPtr.Zero))throw new Exception();uint code=0,length=4;result.Phase="status";if(!WinHttpQueryHeaders(request,19|0x20000000,IntPtr.Zero,ref code,ref length,IntPtr.Zero))throw new Exception();result.HttpStatus=code;result.Phase="complete";
   IntPtr cert=IntPtr.Zero;uint certLength=(uint)IntPtr.Size;if(WinHttpQueryOption(request,78,ref cert,ref certLength)&&cert!=IntPtr.Zero){try{using(var x=new System.Security.Cryptography.X509Certificates.X509Certificate2(cert)){foreach(var ext in x.Extensions){if(ext.Oid.Value=="2.5.29.31")result.HasCrlDistributionPoints=true;if(ext.Oid.Value=="1.3.6.1.5.5.7.1.1")result.HasAuthorityInfoAccess=true;}result.CertificateExpiryUtc=x.NotAfter.ToUniversalTime().ToString("o");using(var sha=System.Security.Cryptography.SHA256.Create()){result.CertificateSha256=BitConverter.ToString(sha.ComputeHash(x.RawData)).Replace("-","");}}}finally{CertFreeCertificateContext(cert);}}
  }catch{result.Win32Error=Marshal.GetLastWin32Error();}finally{if(request!=IntPtr.Zero)WinHttpCloseHandle(request);if(connection!=IntPtr.Zero)WinHttpCloseHandle(connection);if(session!=IntPtr.Zero)WinHttpCloseHandle(session);GC.KeepAlive(callback);}return result;
 }
}
