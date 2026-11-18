using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
namespace Slate {
 internal static class IcalConnectionOffline {
  private sealed class MemoryTokens:IGoogleTokenStore {internal string Json;public string Read(){return Json;}public void Write(string value){Json=value;}}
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
      int prior=downloads;var extra=Call(repo,service,"google.connect",D("url",url.Replace("SYNTHETIC","SECOND"),"name","Second synthetic","add",true));string extraId=(string)extra["calendarId"];
      Assert((bool)extra["added"]&&downloads==prior+1&&repo.Json.Serialize(Call(repo,service,"google.calendars")).Contains("Second synthetic"),"An additional private feed is registered with its own name");
      Assert((repo.Call("settings.get",D("key","google.ical")) as string)==original,"Adding a feed preserves the legacy credential and cache byte-for-byte");
      prior=downloads;extra=Call(repo,service,"google.connect",D("url",url.Replace("SYNTHETIC","SECOND"),"name","Do not overwrite","add",true));Assert(!(bool)extra["added"]&&downloads==prior&&!repo.Json.Serialize(Call(repo,service,"google.calendars")).Contains("Do not overwrite"),"Duplicate additions do not download, duplicate or replace the saved calendar");
      var extraEvents=Call(repo,service,"google.events",D("calendarId",extraId,"force",true));Assert((string)extraEvents["calendarId"]==extraId&&downloads==prior+1&&(repo.Call("settings.get",D("key","google.ical")) as string)==original,"Refreshing one feed uses its own cache without altering the original feed");
      using(var raw=new Sqlite(repo.DatabasePath)){string encrypted=(string)raw.Query("SELECT protected_value FROM sync_state WHERE key=?","google.ical.source."+extraId)[0]["protected_value"];Assert(!encrypted.Contains("private-")&&!encrypted.Contains("VCALENDAR")&&!encrypted.Contains("Second synthetic"),"Additional private URLs, names and caches are encrypted at rest");}
      string index=repo.Call("settings.get",D("key","google.ical.sources")) as string;
      failed=false;try{Call(repo,service,"google.connect",D("url",url.Replace("SYNTHETIC","FAIL"),"add",true));}catch{failed=true;}Assert(failed&&(repo.Call("settings.get",D("key","google.ical.sources")) as string)==index,"Failed additions leave all existing source registrations intact");
      failed=false;prior=downloads;try{Call(repo,service,"google.events",D("calendarId","ical-000000000000000000000000","force",true));}catch{failed=true;}Assert(failed&&downloads==prior,"An unknown calendar ID cannot read another calendar's feed");
      string shortFixture=fixture;fixture="BEGIN:VCALENDAR\r\n"+new string('x',1000100)+"\r\nEND:VCALENDAR\r\n";failed=false;try{Call(repo,service,"google.connect",D("url",url.Replace("SYNTHETIC","OVERSIZED"),"add",true));}catch{failed=true;}finally{fixture=shortFixture;}Assert(failed&&(repo.Call("settings.get",D("key","google.ical.sources")) as string)==index,"A failed oversized save rolls back the source registry and preserves existing calendars");
      using(var restarted=new GoogleConnection(repo,requested=>Task.FromResult(fixture),new MemoryTokens())){Assert(repo.Json.Serialize(Call(repo,restarted,"google.calendars")).Contains(extraId),"Multiple feed registrations survive service restart");}
      Call(repo,service,"google.disconnect",D("calendarId",extraId));Assert((bool)Call(repo,service,"google.status")["connected"]&&!repo.Json.Serialize(Call(repo,service,"google.calendars")).Contains(extraId)&&(repo.Call("settings.get",D("key","google.ical")) as string)==original,"Disconnecting one calendar preserves every remaining feed and the original credential");
      state=Call(repo,service,"google.disconnect");Assert(!(bool)state["connected"]&&repo.Call("settings.get",D("key","google.ical"))==null,"Disconnect clears only the local iCal connection");
      Assert((repo.Call("settings.get",D("key","google.config")) as string).StartsWith("{invalid"),"Switching connection modes leaves existing OAuth configuration intact");
     }
     repo.Call("settings.set",D("key","google.config","value",repo.Json.Serialize(D("clientId","synthetic.apps.googleusercontent.com","clientSecret","SYNTHETIC_CLIENT"))));repo.Call("settings.set",D("key","google.connectionMode","value","oauth"));
     var tokens=new MemoryTokens{Json=repo.Json.Serialize(D("access_token","SYNTHETIC_ACCESS","permissionsVersion","events-read-v1","expiresAt","2099-01-01T00:00:00Z"))};int accountRequests=0;
     using(var mixed=new GoogleConnection(repo,requested=>Task.FromResult(fixture),tokens,(requested,method,body,bearer,etag)=>{accountRequests++;return Task.FromResult<object>(D("status",200,"body",D("items",new object[]{D("id","account-calendar","summary","Account synthetic","accessRole","reader")})));})){
      var state=Call(repo,mixed,"google.connect",D("url",url,"add",true));Assert((string)state["mode"]=="mixed"&&(bool)state["connected"],"Adding a private feed keeps the existing OAuth connection active");
      string listed=repo.Json.Serialize(Call(repo,mixed,"google.calendars"));Assert(listed.Contains("account-calendar")&&listed.Contains("\"source\":\"ical\"")&&listed.Contains("\"source\":\"oauth\""),"Mixed connections list OAuth calendars and private feeds with distinct read routes");
      int prior=accountRequests;Call(repo,mixed,"google.events",D("calendarId",state["calendarId"],"force",true));Assert(accountRequests==prior,"Private feed requests never use the OAuth transport");
      state=Call(repo,mixed,"google.oauth.disconnect");Assert((bool)state["connected"]&&(string)state["mode"]=="ical","Disconnecting the Google account preserves the private feed connections");
     }
    }
    File.WriteAllText(Path.Combine(output,"ical-connection-report.json"),new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new {passed=true,count=Checks.Count,checks=Checks}));return 0;
   }catch(Exception error){Console.Error.WriteLine(error.Message);return 1;}
  }
 }
}
