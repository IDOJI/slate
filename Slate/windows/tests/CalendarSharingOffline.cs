using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Slate {
    internal static class CalendarSharingOffline {
        private static int checks;
        private static Dictionary<string,object> D(params object[] args){var d=new Dictionary<string,object>();for(int i=0;i<args.Length;i+=2)d[(string)args[i]]=args[i+1];return d;}
        private static void Assert(bool value,string name){if(!value)throw new Exception(name);checks++;Console.WriteLine("PASS "+name);}
        private static object Call(IcalCalendarService service,string method,Dictionary<string,object> args=null){return service.Handle(method,args??D()).GetAwaiter().GetResult();}
        private static Dictionary<string,object> Normalize(Repository repo,object value){return Repository.Obj(repo.Json.DeserializeObject(repo.Json.Serialize(value)));}
        private static string Get(Repository repo,string key){return repo.Call("settings.get",D("key",key)) as string;}
        private static void Set(Repository repo,string key,object value){repo.Call("settings.set",D("key",key,"value",value==null?null:value is string?value:repo.Json.Serialize(value)));}
        private static bool Fails(Action action){try{action();return false;}catch{return true;}}
        private static Dictionary<string,object> Stamp(int clock,object value){return D("clock",clock,"writer",new string('a',32),"value",value);}
        private static Dictionary<string,object> Entry(string url,string name,string color=null,bool visible=true){return D("present",Stamp(1,true),"source",Stamp(2,"ical"),"url",Stamp(3,url),"name",Stamp(4,name),"visible",Stamp(5,visible),"color",Stamp(6,color));}
        private static Dictionary<string,object> Document(params object[] entries){return D("version",1,"entries",D(entries));}
        private static Dictionary<string,object> Read(Repository repo,GoogleCalendarSharing service,Dictionary<string,object> binding){return Normalize(repo,service.Handle("google.sharing.read",D("binding",binding)));}
        private static object Apply(Repository repo,GoogleCalendarSharing service,Dictionary<string,object> binding,Dictionary<string,object> doc){var state=Read(repo,service,binding);return service.Handle("google.sharing.apply",D("binding",binding,"fingerprint",state["fingerprint"],"document",doc));}
        internal static int Main(string[] args){try{return Run(args);}catch(Exception error){Console.WriteLine("FAIL "+error.Message);return 1;}}
        private static string StoredBytes(string path){using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite))using(var data=new MemoryStream()){stream.CopyTo(data);return Encoding.UTF8.GetString(data.ToArray());}}
        private static int Run(string[] args){
            string root=Path.GetFullPath(args[0]),url="https://calendar.google.com/calendar/ical/work%40example.test/private-SYNTHETIC/basic.ics",other="https://calendar.google.com/calendar/ical/personal%40example.test/private-SYNTHETIC/basic.ics";int downloads=0;
            var binding=D("url","https://synthetic.supabase.co","userId","synthetic-owner");string code="SLATE1-"+new string('A',43),id=IcalCalendarService.Identity(url),otherId=IcalCalendarService.Identity(other);
            Func<string,Task<string>> transport=value=>{downloads++;return Task.FromResult("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Synthetic\r\nEND:VCALENDAR\r\n");};
            using(var repo=new Repository(Path.Combine(root,"first")))using(var ical=new IcalCalendarService(repo,transport)){
                Set(repo,"sync.binding",binding);Set(repo,"google.tokens","SYNTHETIC_OAUTH_TOKEN");Call(ical,"google.connect",D("url",url));string legacy=Get(repo,"google.ical");var sharing=new GoogleCalendarSharing(repo,ical);
                var publicStatus=Normalize(repo,sharing.Handle("google.sharing.status",D()));Assert(!(bool)publicStatus["enabled"]&&!(bool)publicStatus["paired"],"Sharing starts disabled without reading or uploading any real account");
                Assert(Fails(()=>sharing.Handle("google.sharing.enable",D("binding",binding,"code","SLATE1-"+new string('A',42)+"B"))),"Native pairing rejects a noncanonical base64 key before changing state");
                sharing.Handle("google.sharing.enable",D("binding",binding,"code",code));var state=Read(repo,sharing,binding);string serialized=repo.Json.Serialize(state);
                Assert(serialized.Contains(url)&&!serialized.Contains("BEGIN:VCALENDAR")&&!serialized.Contains("SYNTHETIC_OAUTH_TOKEN"),"Dedicated local snapshot contains connection settings but excludes event caches and OAuth grants");
                Assert(!repo.Json.Serialize(sharing.Handle("google.sharing.status",D())).Contains(code)&&!repo.Json.Serialize(sharing.Handle("google.sharing.status",D())).Contains(url),"Public sharing status redacts connection URLs and the pairing key");
                Assert(!StoredBytes(repo.DatabasePath).Contains(url)&&!StoredBytes(repo.DatabasePath).Contains(code),"Sharing state and pairing code are encrypted in local storage");
                var unchanged=Normalize(repo,Apply(repo,sharing,binding,Document(id,Entry(url,"Synthetic"))));Assert(!(bool)unchanged["changed"]&&Get(repo,"google.ical")==legacy,"Initial sharing preserves the existing legacy connection/cache byte-for-byte");
                var wrong=D("url","https://other.supabase.co","userId","other");Assert(Fails(()=>sharing.Handle("google.sharing.read",D("binding",wrong)))&&Fails(()=>sharing.Handle("google.sharing.code",D("binding",wrong))),"A different account/project cannot read the local pairing code or settings snapshot");
                var stale=Read(repo,sharing,binding);Set(repo,"google.calendarColors",D(id,"#123456"));Assert(Fails(()=>sharing.Handle("google.sharing.apply",D("binding",binding,"fingerprint",stale["fingerprint"],"document",Document(id,Entry(url,"Synthetic"))))),"Concurrent local preference edits reject stale remote application before writing");
                var desired=Document(id,Entry(url,"Work","#335577",false),otherId,Entry(other,"Personal","#abcdef"));int before=downloads;Apply(repo,sharing,binding,desired);
                Assert(downloads==before&&((IList)Normalize(repo,Call(ical,"google.calendars"))["items"]).Count==2,"Applying shared source registrations does not contact Google and retains every source");
                Assert(Get(repo,"google.calendarIds").Contains(otherId)&&!Get(repo,"google.calendarIds").Contains(id)&&Get(repo,"google.calendarColors").Contains("#335577"),"Visibility and display colors apply with the connection list atomically");
                Call(ical,"google.events",D("calendarId",id));Assert(downloads==before,"Existing feed cache is reused after a remote name/color update");Call(ical,"google.events",D("calendarId",otherId));Assert(downloads==before+1,"An imported private feed downloads only when its events are requested");
                string registry=Get(repo,"google.ical.sources"),savedState=Get(repo,"google.sharing.private"),savedColors=Get(repo,"google.calendarColors");
                using(var sql=new Sqlite(repo.DatabasePath)){
                    sql.Execute("CREATE TRIGGER synthetic_share_failure BEFORE UPDATE ON sync_state WHEN NEW.key='google.sharing.private' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END");
                    Assert(Fails(()=>Apply(repo,sharing,binding,Document(id,Entry(url,"Changed","#ffffff"))))&&Get(repo,"google.ical.sources")==registry&&Get(repo,"google.sharing.private")==savedState&&Get(repo,"google.calendarColors")==savedColors,"A final-state save failure rolls back source, visibility, color and sharing-baseline changes");
                    sql.Execute("DROP TRIGGER synthetic_share_failure");
                }
                var invalid=Document(id,Entry(other,"Mismatched"));Assert(Fails(()=>Apply(repo,sharing,binding,invalid))&&Get(repo,"google.ical.sources")==registry,"A forged URL/calendar identity cannot replace local connections");
                var badClock=Entry(url,"Invalid");((Dictionary<string,object>)badClock["name"])["clock"]="4";var badVersion=Document(id,Entry(url,"Invalid"));badVersion["version"]=true;
                Assert(Fails(()=>Apply(repo,sharing,binding,Document(id,badClock)))&&Fails(()=>Apply(repo,sharing,binding,badVersion))&&Get(repo,"google.sharing.private")==savedState,"Native document validation rejects coerced clock/version types without changing saved settings");
                var removed=Entry(url,"Work");removed["present"]=Stamp(20,false);Apply(repo,sharing,binding,Document(id,removed,otherId,Entry(other,"Personal")));
                Assert(((IList)Normalize(repo,Call(ical,"google.calendars"))["items"]).Count==1&&Get(repo,"google.ical.source."+id)!=null,"Shared disconnects affect the intended source while retaining an archived local cache");
                Assert(Get(repo,"google.tokens")=="SYNTHETIC_OAUTH_TOKEN"&&((IList)repo.Call("sync.pending",D())).Count==0,"Google credentials, tasks and the task outbox remain unchanged");
                sharing.Handle("google.sharing.pause",D("binding",binding));Assert(sharing.Handle("google.sharing.read",D("binding",binding))==null&&((IList)Normalize(repo,Call(ical,"google.calendars"))["items"]).Count==1,"Pausing this device stops sharing without disconnecting its calendars");
            }
            using(var repo=new Repository(Path.Combine(root,"first")))using(var ical=new IcalCalendarService(repo,transport)){
                var sharing=new GoogleCalendarSharing(repo,ical);var status=Normalize(repo,sharing.Handle("google.sharing.status",D()));Assert((bool)status["paired"]&&!(bool)status["enabled"],"Pairing, shared state and the paused preference survive restart");sharing.Handle("google.sharing.enable",D("binding",binding,"code",code));Assert(Read(repo,sharing,binding)["bootstrap"].Equals(false),"Resuming preserves the existing causal history and applied baseline");
            }
            File.WriteAllText(Path.Combine(root,"calendar-sharing-report.json"),"{\"passed\":true,\"count\":"+checks+",\"liveAccountUsed\":false}",new UTF8Encoding(false));Console.WriteLine("Calendar sharing native checks passed: "+checks);return 0;
        }
    }
}
