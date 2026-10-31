using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
namespace Slate {
 internal static class IcalConnectionOffline {
  private sealed class MemoryTokens:IGoogleTokenStore {public string Read(){return null;}public void Write(string value){}}
  private static readonly List<string> Checks=new List<string>();
  private static Dictionary<string,object> D(params object[] pairs){var d=new Dictionary<string,object>();for(int i=0;i<pairs.Length;i+=2)d[(string)pairs[i]]=pairs[i+1];return d;}
  private static void Assert(bool ok,string name){if(!ok)throw new Exception(name);Checks.Add(name);Console.WriteLine("PASS "+name);}
  private static Dictionary<string,object> Call(Repository repo,GoogleConnection service,string method,Dictionary<string,object> args=null){return Repository.Obj(repo.Json.DeserializeObject(repo.Json.Serialize(service.Handle(method,args??D()).GetAwaiter().GetResult())));}
  private static int Main(string[] args){
   try{
    string output=Path.GetFullPath(args[0]);Repository.CheckPath(output);Directory.CreateDirectory(output);
    using(var repo=new Repository(Path.Combine(output,"data"))){
     repo.Call("settings.set",D("key","google.config","value","{invalid synthetic OAuth configuration"));
     repo.Call("settings.set",D("key","google.connectionMode","value","oauth"));
     string fixture="BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Synthetic routines\r\nEND:VCALENDAR\r\n",url="https://calendar.google.com/calendar/ical/fixture%40example.test/private-SYNTHETIC/basic.ics";
     int downloads=0;
     using(var service=new GoogleConnection(repo,requested=>{downloads++;if(requested.Contains("FAIL"))throw new Exception("Do not expose "+requested);return Task.FromResult(fixture);},new MemoryTokens())){
      var state=Call(repo,service,"google.status");Assert(!(bool)state["connected"],"Unreadable OAuth configuration returns an actionable state without blocking address entry");
      state=Call(repo,service,"google.connect",D("url",url));Assert((bool)state["connected"]&&(string)state["mode"]=="ical"&&!(bool)Repository.Obj(state["oauth"])["configured"],"Private iCal connection succeeds independently of broken OAuth configuration");
      Assert(!repo.Json.Serialize(state).Contains("private-")&&!repo.Json.Serialize(state).Contains("BEGIN:VCALENDAR"),"Status never exposes private addresses or cached calendar data");
      var calendars=Call(repo,service,"google.calendars");Assert(repo.Json.Serialize(calendars).Contains("Synthetic routines")&&repo.Json.Serialize(calendars).Contains("reader"),"The connected feed is listed as a read-only calendar");
      var events=Call(repo,service,"google.events",D("force",false));Assert((string)events["ics"]==fixture&&downloads==1,"Initial display reuses the freshly downloaded feed without an immediate second download");
      string original=repo.Call("settings.get",D("key","google.ical")) as string;bool failed=false;
      try{Call(repo,service,"google.connect",D("url","https://calendar.google.com/calendar/ical/fixture%40example.test/public/basic.ics"));}catch{failed=true;}
      Assert(failed&&(repo.Call("settings.get",D("key","google.ical")) as string)==original,"An invalid public address preserves the existing private connection");
      failed=false;try{Call(repo,service,"google.connect",D("url",url.Replace("SYNTHETIC","FAIL")));}catch(Exception error){failed=!error.ToString().Contains("private-FAIL");}
      Assert(failed&&(repo.Call("settings.get",D("key","google.ical")) as string)==original,"Failed downloads preserve the saved feed and redact the requested address");
      repo.Call("settings.set",D("key","google.connectionMode","value","oauth"));state=Call(repo,service,"google.useIcal");Assert((bool)state["connected"]&&(string)state["mode"]=="ical","Stored iCal mode can be restored even while OAuth settings are unreadable");
      state=Call(repo,service,"google.disconnect");Assert(!(bool)state["connected"]&&repo.Call("settings.get",D("key","google.ical"))==null,"Disconnect clears only the local iCal connection");
      Assert((repo.Call("settings.get",D("key","google.config")) as string).StartsWith("{invalid"),"Switching connection modes leaves existing OAuth configuration intact");
     }
    }
    File.WriteAllText(Path.Combine(output,"ical-connection-report.json"),new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new {passed=true,count=Checks.Count,checks=Checks}));return 0;
   }catch(Exception error){Console.Error.WriteLine(error.Message);return 1;}
  }
 }
}
