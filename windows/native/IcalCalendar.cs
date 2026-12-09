using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Slate {
    // The URL is a calendar credential. It never appears in status, logs or task data.
    internal sealed class IcalCalendarService : IDisposable {
        private readonly Repository repo;
        private readonly Func<string,Task<string>> transport;
        private readonly SemaphoreSlim gate=new SemaphoreSlim(1,1);
        private readonly HashSet<HttpWebRequest> requests=new HashSet<HttpWebRequest>();
        private int epoch;
        private bool disposed;
        private string lastError="";
        internal IcalCalendarService(Repository repository,Func<string,Task<string>> testTransport=null){repo=repository;transport=testTransport;}
        private static Dictionary<string,object> Map(params object[] pairs){var d=new Dictionary<string,object>();for(int i=0;i<pairs.Length;i+=2)d[(string)pairs[i]]=pairs[i+1];return d;}
        private static string Str(Dictionary<string,object> d,string key){object v;return d.TryGetValue(key,out v)?v as string??"":"";}
        private void Check(int generation){if(disposed||generation!=epoch)throw new OperationCanceledException();}
        private const string SourceIndex="google.ical.sources";
        private sealed class Feed {internal string Key,Id;internal Dictionary<string,object> Data;}
        private Dictionary<string,object> Read(string key="google.ical"){Check(epoch);var value=repo.Call("settings.get",Map("key",key)) as string;return String.IsNullOrEmpty(value)?Map():Repository.Obj(repo.Json.DeserializeObject(value));}
        private void Save(Dictionary<string,object> value,int generation){Check(generation);repo.Call("settings.set",Map("key","google.ical","value",value==null?null:repo.Json.Serialize(value)));}
        private List<string> SourceIds(){var state=Read(SourceIndex);object raw;if(!state.TryGetValue("ids",out raw))return new List<string>();var ids=raw as IList;if(ids==null||ids.Count>100)throw new InvalidOperationException("캘린더 연결 목록을 확인해 주세요.");var result=new List<string>();foreach(object value in ids){string id=value as string;if(id==null||!System.Text.RegularExpressions.Regex.IsMatch(id,"^ical-[a-f0-9]{24}$")||result.Contains(id))throw new InvalidOperationException("캘린더 연결 목록을 확인해 주세요.");result.Add(id);}return result;}
        private List<Feed> Feeds(){var result=new List<Feed>();var legacy=Read();if(Str(legacy,"url")!="")result.Add(new Feed{Key="google.ical",Id=Identity(Str(legacy,"url")),Data=legacy});foreach(string id in SourceIds()){string key="google.ical.source."+id;var data=Read(key);if(Str(data,"url")==""||Identity(Str(data,"url"))!=id)throw new InvalidOperationException("캘린더 연결 정보를 확인해 주세요.");if(!result.Any(feed=>feed.Id==id))result.Add(new Feed{Key=key,Id=id,Data=data});}return result;}
        private Feed SelectFeed(Dictionary<string,object> args){var feeds=Feeds();string id=Str(args,"calendarId");var feed=id==""?feeds.FirstOrDefault():feeds.FirstOrDefault(item=>item.Id==id);if(feed==null)throw new InvalidOperationException("연결된 캘린더를 다시 선택해 주세요.");return feed;}
        internal static bool ValidUrl(string value){Uri uri;return value.Length<4096&&Uri.TryCreate(value,UriKind.Absolute,out uri)&&uri.Scheme=="https"&&uri.Host=="calendar.google.com"&&uri.IsDefaultPort&&uri.UserInfo==""&&uri.Query==""&&uri.Fragment==""&&System.Text.RegularExpressions.Regex.IsMatch(uri.AbsolutePath,@"^/calendar/ical/[^/]+/private-[A-Za-z0-9]+/basic\.ics$");}
        internal static string Identity(string url){using(var sha=SHA256.Create())return "ical-"+BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(url))).Replace("-","").ToLowerInvariant().Substring(0,24);}
        internal List<Dictionary<string,object>> SharingSources(){return Feeds().Select(feed=>Map("id",feed.Id,"source","ical","url",Str(feed.Data,"url"),"name",Str(feed.Data,"name"))).ToList();}
        internal void PrepareSharedSources(List<Dictionary<string,object>> items,Dictionary<string,string> updates){
            var feeds=Feeds();var ids=new List<string>();var desired=items.Where(item=>Str(item,"source")=="ical").ToList();
            if(desired.Count>100)throw new InvalidOperationException("연결 가능한 캘린더 수를 초과했습니다.");
            foreach(var item in desired){string id=Str(item,"id"),url=Str(item,"url");if(!ValidUrl(url)||Identity(url)!=id)throw new InvalidOperationException("공유 캘린더 연결 주소가 올바르지 않습니다.");var old=feeds.FirstOrDefault(feed=>feed.Id==id);string key=old==null?"google.ical.source."+id:old.Key;var data=old==null?Read(key):old.Data;if(Str(data,"url")!=url)data=Map("url",url,"ics","","fetchedAt","");data["name"]=Str(item,"name");updates[key]=repo.Json.Serialize(data);if(key!="google.ical")ids.Add(id);}
            foreach(var old in feeds.Where(feed=>feed.Key=="google.ical"&&!desired.Any(item=>Str(item,"id")==feed.Id))){updates["google.ical.source."+old.Id]=repo.Json.Serialize(old.Data);updates["google.ical"]=null;}
            updates[SourceIndex]=repo.Json.Serialize(Map("ids",ids));updates["google.multiCalendar"]="true";
        }
        internal void InvalidateSharingReads(){Cancel();}
        private object Status(){var feeds=Feeds();bool connected=feeds.Count>0;return new {configured=connected,connected=connected,connecting=false,mode="ical",readOnly=true,canCreate=false,canDelete=false,multiCalendar=true,calendarCount=feeds.Count,calendarName=connected?Str(feeds[0].Data,"name"):"",lastSyncedAt=connected?feeds.Select(feed=>Str(feed.Data,"fetchedAt")).OrderBy(value=>value,StringComparer.Ordinal).First():"",lastError=lastError};}
        private object ConnectionResult(string id,bool added){var result=Repository.Obj(repo.Json.DeserializeObject(repo.Json.Serialize(Status())));result["calendarId"]=id;result["added"]=added;return result;}
        private static string CalendarName(string text){text=text.Replace("\r\n ","").Replace("\r\n\t","");foreach(string line in text.Replace("\r\n","\n").Split('\n'))if(line.StartsWith("X-WR-CALNAME:",StringComparison.OrdinalIgnoreCase))return line.Substring(13).Replace(@"\n"," ").Replace(@"\,",",").Replace(@"\;",";").Replace(@"\\",@"\");return "Google Calendar";}
        private async Task<string> Download(string url,int generation){
            Check(generation);
            if(!ValidUrl(url))throw new InvalidOperationException("비공개 iCal 주소를 확인해 주세요.");
            if(transport!=null){string fixture=await transport(url);Check(generation);return Validate(fixture);}
            ServicePointManager.SecurityProtocol|=SecurityProtocolType.Tls12;
            var request=(HttpWebRequest)WebRequest.Create(url);request.Method="GET";request.AllowAutoRedirect=false;request.Timeout=20000;request.ReadWriteTimeout=20000;request.UserAgent="Slate/0.6.33";
            lock(requests)requests.Add(request);
            using(var timer=new Timer(delegate{request.Abort();},null,20000,Timeout.Infinite))try{
                using(var response=(HttpWebResponse)await request.GetResponseAsync()){
                    if(response.StatusCode!=HttpStatusCode.OK)throw new Exception();
                    using(var input=response.GetResponseStream())using(var output=new MemoryStream()){
                        var buffer=new byte[8192];int count;while((count=await input.ReadAsync(buffer,0,buffer.Length))>0){Check(generation);if(output.Length+count>8*1024*1024)throw new Exception();output.Write(buffer,0,count);}
                        Check(generation);return Validate(Encoding.UTF8.GetString(output.ToArray()).TrimStart('\uFEFF'));
                    }
                }
            }finally{lock(requests)requests.Remove(request);}
        }
        private static string Validate(string text){if(text==null||text.Length>8*1024*1024||!text.TrimStart().StartsWith("BEGIN:VCALENDAR",StringComparison.Ordinal)||!text.Contains("END:VCALENDAR"))throw new Exception();return text;}
        internal async Task<object> Handle(string method,Dictionary<string,object> args){
            Check(epoch);int generation=epoch;
            try{
                if(method=="google.status")return Status();
                if(method=="google.disconnect"){
                    Cancel();generation=epoch;await gate.WaitAsync();try{Check(generation);string id=Str(args,"calendarId");var feeds=Feeds();if(id!=""&&!feeds.Any(feed=>feed.Id==id))throw new InvalidOperationException("연결된 캘린더를 다시 선택해 주세요.");var ids=SourceIds();var updates=new Dictionary<string,string>();foreach(var feed in feeds.Where(feed=>id==""||feed.Id==id)){updates[feed.Key]=null;ids.Remove(feed.Id);}updates[SourceIndex]=repo.Json.Serialize(Map("ids",ids));repo.StoreCalendarSettings(updates);lastError="";return Status();}finally{gate.Release();}
                }
                if(method=="google.cancel"){Cancel();return Status();}
                if(method=="google.push"||method=="google.update"||method=="google.create"||method=="google.delete")throw new InvalidOperationException("Google 일정은 읽기 전용입니다. Google Calendar에서 수정해 주세요.");
                if(method=="google.configure")throw new InvalidOperationException("Google Calendar는 비공개 iCal 주소로 연결하는 읽기 전용 기능입니다.");
                if(method=="google.connect"){
                    string url=Str(args,"url").Trim();if(!ValidUrl(url))throw new InvalidOperationException("Google Calendar의 ‘iCal 형식의 비공개 주소’를 붙여 넣어 주세요.");
                    object raw;bool add=args.TryGetValue("add",out raw)&&raw is bool&&(bool)raw;
                    if(add){await gate.WaitAsync();try{Check(generation);string id=Identity(url);if(Feeds().Any(feed=>feed.Id==id)){lastError="";return ConnectionResult(id,false);}var ids=SourceIds();if(ids.Count>=100)throw new InvalidOperationException("연결 가능한 캘린더 수를 초과했습니다.");string name=Str(args,"name").Trim();if(name.Length>120)throw new InvalidOperationException("캘린더 이름은 120자 이내로 입력해 주세요.");var text=await Download(url,generation);ids.Add(id);repo.StoreCalendarSettings(new Dictionary<string,string>{{"google.ical.source."+id,repo.Json.Serialize(Map("url",url,"ics",text,"name",name!=""?name:CalendarName(text),"fetchedAt",DateTimeOffset.UtcNow.ToString("o")))},{SourceIndex,repo.Json.Serialize(Map("ids",ids))}});lastError="";return ConnectionResult(id,true);}finally{gate.Release();}}
                    Cancel();generation=epoch;await gate.WaitAsync();try{var text=await Download(url,generation);Save(Map("url",url,"ics",text,"name",CalendarName(text),"fetchedAt",DateTimeOffset.UtcNow.ToString("o")),generation);lastError="";return Status();}finally{gate.Release();}
                }
                if(method=="google.calendars"){var feeds=Feeds();return new {items=feeds.Select((feed,index)=>new {id=feed.Id,summary=Str(feed.Data,"name"),primary=index==0,accessRole="reader",source="ical"}).ToArray()};}
                if(method=="google.events"){
                    await gate.WaitAsync();try{
                        Check(generation);var feed=SelectFeed(args);var c=feed.Data;string url=Str(c,"url");
                        DateTimeOffset fetched;object force;bool refresh=args.TryGetValue("force",out force)&&force is bool&&(bool)force;
                        if(refresh||!DateTimeOffset.TryParse(Str(c,"fetchedAt"),out fetched)||DateTimeOffset.UtcNow-fetched>TimeSpan.FromMinutes(5)){
                            c["ics"]=await Download(url,generation);c["fetchedAt"]=DateTimeOffset.UtcNow.ToString("o");Check(generation);repo.StoreCalendarSettings(new Dictionary<string,string>{{feed.Key,repo.Json.Serialize(c)}});
                        }
                        lastError="";return new {ics=Str(c,"ics"),calendarId=Identity(url),lastSyncedAt=Str(c,"fetchedAt")};
                    }finally{gate.Release();}
                }
                throw new InvalidOperationException("지원하지 않는 캘린더 요청입니다.");
            }catch(OperationCanceledException){throw new Exception("캘린더 작업이 취소되었습니다.");}
            catch(InvalidOperationException){throw;}
            catch{Check(generation);lastError="캘린더를 읽지 못했습니다. 인터넷 연결과 비공개 iCal 주소를 확인해 주세요. 기존 연결은 유지됩니다.";throw new Exception(lastError);}
        }
        private void Cancel(){epoch++;lock(requests){foreach(var request in requests)request.Abort();}}
        public void Dispose(){if(disposed)return;Cancel();disposed=true;}
    }
}
