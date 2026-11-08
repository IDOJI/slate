"""Compile the production C# v3 repository with isolated non-Windows adapters.

Requires a local .NET 8 SDK and the system SQLite library. This is NOT a native
Windows/DPAPI/WebView2 test. Production KeepBoth.cs and its assertions are copied
byte-for-byte; only the temp Repository.CheckPath is confined to the fixture.
Artifacts are retained. No real profile, credentials or network is used.
"""
from pathlib import Path
import os,sys,tempfile,subprocess,hashlib

root=Path(__file__).resolve().parents[1]
dotnet=Path(sys.argv[1]).resolve()
run=Path(tempfile.mkdtemp(prefix='slate-keep-both-csharp-'))
for name in [*root.glob('native/Repository*.cs'),*(root/'native'/n for n in ['KeepBoth.cs','Sqlite.cs','UnicodeNames.cs','SelfTestKeepBoth.cs']),root/'tests/KeepBothOffline.cs']:
 (run/name.name).write_bytes(name.read_bytes())
 assert hashlib.sha256((run/name.name).read_bytes()).digest()==hashlib.sha256(name.read_bytes()).digest()
if (root/'native/SyncStore.cs').is_file():
 (run/'SyncStore.cs').write_bytes((root/'native/SyncStore.cs').read_bytes())
p=run/'Repository.cs';s=p.read_text();start=s.index('internal static void CheckPath(string path) {');body=s.index('{',start);depth=1;end=body+1
while depth:
 if s[end]=='{':depth+=1
 elif s[end]=='}':depth-=1
 end+=1
replacement='''{
 string allowed=Path.GetFullPath(Environment.GetEnvironmentVariable("SLATE_PORTABLE_TEST_ROOT"))+Path.DirectorySeparatorChar;
 if(!Path.GetFullPath(path).StartsWith(allowed,StringComparison.Ordinal))throw new IOException("Outside synthetic fixture");
}'''
p.write_text(s[:body]+replacement+s[end:])
(run/'Fixture.csproj').write_text('''<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework><LangVersion>5</LangVersion><ImplicitUsings>disable</ImplicitUsings><Nullable>disable</Nullable><StartupObject>FixtureBootstrap</StartupObject></PropertyGroup></Project>''')
(run/'NuGet.Config').write_text('<configuration><packageSources><clear /></packageSources></configuration>')
(run/'PortableAdapters.cs').write_text(r'''
using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Runtime.InteropServices;
// A test-only JSON shape adapter; production Windows uses JavaScriptSerializer.
namespace System.Web.Script.Serialization {
 public sealed class JavaScriptSerializer {
  public int MaxJsonLength {get;set;} public int RecursionLimit {get;set;}
  public string Serialize(object value){return JsonSerializer.Serialize(value,value==null?typeof(object):value.GetType());}
  public object DeserializeObject(string text){using(var doc=JsonDocument.Parse(text)){return Read(doc.RootElement);}}
  private object Read(JsonElement value){switch(value.ValueKind){
   case JsonValueKind.Object:var result=new Dictionary<string,object>();foreach(var p in value.EnumerateObject())result[p.Name]=Read(p.Value);return result;
   case JsonValueKind.Array:var list=new List<object>();foreach(var p in value.EnumerateArray())list.Add(Read(p));return list.ToArray();
   case JsonValueKind.String:return value.GetString();case JsonValueKind.True:return true;case JsonValueKind.False:return false;
   case JsonValueKind.Number:int small;long large;if(value.TryGetInt32(out small))return small;if(value.TryGetInt64(out large))return large;return value.GetDouble();default:return null;
  }}
 }
}
// Credential paths are deliberately unavailable, never replaced with plaintext.
namespace System.Security.Cryptography {
 public enum DataProtectionScope {CurrentUser,LocalMachine}
 public static class ProtectedData {
  public static byte[] Protect(byte[] value,byte[] entropy,DataProtectionScope scope){throw new PlatformNotSupportedException("No DPAPI in isolated portable fixture");}
  public static byte[] Unprotect(byte[] value,byte[] entropy,DataProtectionScope scope){throw new PlatformNotSupportedException("No DPAPI in isolated portable fixture");}
 }
}
internal static class FixtureBootstrap {
 public static int Main(string[] args){
  NativeLibrary.SetDllImportResolver(typeof(Slate.Repository).Assembly,(name,assembly,path)=>name=="winsqlite3.dll"?NativeLibrary.Load(RuntimeInformation.IsOSPlatform(OSPlatform.OSX)?"/usr/lib/libsqlite3.dylib":"libsqlite3.so.0"):IntPtr.Zero);
  return Slate.KeepBothOffline.Main(args);
 }
}
''')
env=dict(os.environ,DOTNET_CLI_HOME=str(run/'cli-home'),DOTNET_CLI_TELEMETRY_OPTOUT='1',DOTNET_SKIP_FIRST_TIME_EXPERIENCE='1',DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE='true',DOTNET_GENERATE_ASPNET_CERTIFICATE='false',DOTNET_NOLOGO='1',SLATE_PORTABLE_TEST_ROOT=str(run))
subprocess.run([str(dotnet),'build','Fixture.csproj','--configfile',str(run/'NuGet.Config'),'-v:q'],cwd=run,env=env,check=True)
subprocess.run([str(dotnet),str(run/'bin/Debug/net8.0/Fixture.dll'),str(run/'data')],cwd=run,env=env,check=True)
print('Preserved portable C#/SQLite fixture:',run)

if len(sys.argv)>2:
 refs=Path(sys.argv[2]).resolve()
 assert (refs/'mscorlib.dll').is_file()
 compiler=next(dotnet.parent.glob('sdk/*/Roslyn/bincore/csc.dll'))
 original=[*root.glob('native/Repository*.cs'),*(list(root.glob('native/SyncStore.cs'))),*(root/'native'/n for n in ['KeepBoth.cs','Sqlite.cs','UnicodeNames.cs','SelfTestKeepBoth.cs']),root/'tests/KeepBothOffline.cs']
 args=[str(dotnet),str(compiler),'/nologo','/noconfig','/nostdlib+','/target:exe','/platform:x64','/langversion:5','/utf8output','/out:'+str(run/'KeepBothOffline.windows.exe')]
 args+=['/reference:'+str(refs/name) for name in ['mscorlib.dll','System.dll','System.Core.dll','System.Security.dll','System.Web.dll','System.Web.Extensions.dll','System.IO.Compression.dll']]
 subprocess.run(args+[str(p) for p in original],cwd=run,env=env,check=True)
 print('PASS original Windows sources compile as C# 5 / .NET Framework (not executed on this host)')
