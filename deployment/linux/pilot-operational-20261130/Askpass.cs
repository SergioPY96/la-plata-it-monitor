using System;
using System.IO;
using System.IO.Pipes;
public class Askpass {
 public static void Main() {
  try {
   var full=Environment.GetEnvironmentVariable("LAPLATA_AUTH_PIPE");
   var nonce=Environment.GetEnvironmentVariable("LAPLATA_AUTH_NONCE");
   if(full==null||nonce==null||!full.StartsWith(@"\\.\pipe\laplata-ssh-"))Environment.Exit(1);
   using(var pipe=new NamedPipeClientStream(".",full.Substring(9),PipeDirection.InOut)) {
    pipe.Connect(5000);var writer=new StreamWriter(pipe);writer.AutoFlush=true;writer.WriteLine("{\"action\":\"askpass\",\"nonce\":\""+nonce+"\"}");var reader=new StreamReader(pipe);Console.WriteLine(reader.ReadLine());
   }
  } catch { Environment.Exit(1); }
 }
}
