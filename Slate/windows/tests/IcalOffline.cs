using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
namespace Slate {
 internal static class IcalOfflineTest {
  private static Dictionary<string,object> D(params object[] pairs){var d=new Dictionary<string,object>();for(int i=0;i<pairs.Length;i+=2)d[(string)pairs[i]]=pairs[i+1];return d;}
  private static object Call(IcalCalendarService service,string method,Dictionary<string,object> args=null){return service.Handle(method,args??D()).GetAwaiter().GetResult();}
  private static void Check(bool ok,string name){if(!ok)throw new Exception(name);Console.WriteLine("PASS "+name);}
  private static bool Fails(Action work){try{work();return false;}catch{return true;}}
  public static int Main(string[] args){try{using(var repo=new Repository(args[0])){
   int requests=0;bool fail=false;string url="https://calendar.google.com/calendar/ical/test%40example.test/private-testsecret/basic.ics";
   using(var service=new IcalCalendarService(repo,value=>{requests++;if(fail)throw new Exception(value);return Task.FromResult("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:테스트 캘린더\r\nEND:VCALENDAR\r\n");})){
    Check(!IcalCalendarService.ValidUrl("http://localhost/basic.ics")&&!IcalCalendarService.ValidUrl("https://calendar.google.com.evil.test/calendar/ical/a/private-b/basic.ics"),"only private Google HTTPS feed URLs accepted");
    Call(service,"google.connect",D("url",url));string status=repo.Json.Serialize(Call(service,"google.status"));Check(status.Contains("테스트 캘린더")&&!status.Contains("testsecret")&&!status.Contains("calendar/ical"),"status returns name and timestamp but never the secret URL");
    using(var raw=new Sqlite(repo.DatabasePath)){string value=(string)raw.Query("SELECT protected_value FROM sync_state WHERE key=?","google.ical")[0]["protected_value"];Check(!value.Contains("testsecret")&&!value.Contains("VCALENDAR"),"feed URL and cache use native DPAPI encryption");}
    Call(service,"google.events");Check(requests==1,"date navigation reuses fresh feed cache");Call(service,"google.events",D("force",true));Check(requests==2,"manual refresh bypasses cache");
    fail=true;string error="";try{Call(service,"google.connect",D("url",url.Replace("testsecret","newsecret")));}catch(Exception e){error=e.Message;}Check(!error.Contains("newsecret")&&repo.Json.Serialize(Call(service,"google.status")).Contains("\"connected\":true"),"failed replacement preserves original connection and hides URL errors");
    Check(Fails(()=>Call(service,"google.push")),"calendar writes refused");Call(service,"google.disconnect");Check(repo.Call("settings.get",D("key","google.ical"))==null,"disconnect clears only local feed settings");
   }
  }return 0;}catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}}
 }
}
