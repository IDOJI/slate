using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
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
        private Dictionary<string,object> Read(){Check(epoch);var value=repo.Call("settings.get",Map("key","google.ical")) as string;return String.IsNullOrEmpty(value)?Map():Repository.Obj(repo.Json.DeserializeObject(value));}
        private void Save(Dictionary<string,object> value,int generation){Check(generation);repo.Call("settings.set",Map("key","google.ical","value",value==null?null:repo.Json.Serialize(value)));}
        internal static bool ValidUrl(string value){Uri uri;return value.Length<4096&&Uri.TryCreate(value,UriKind.Absolute,out uri)&&uri.Scheme=="https"&&uri.Host=="calendar.google.com"&&uri.IsDefaultPort&&uri.UserInfo==""&&uri.Query==""&&uri.Fragment==""&&System.Text.RegularExpressions.Regex.IsMatch(uri.AbsolutePath,@"^/calendar/ical/[^/]+/private-[A-Za-z0-9]+/basic\.ics$");}
        private static string Identity(string url){using(var sha=SHA256.Create())return "ical-"+BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(url))).Replace("-","").ToLowerInvariant().Substring(0,24);}
        private object Status(){var c=Read();bool connected=Str(c,"url")!="";return new {configured=connected,connected=connected,connecting=false,mode="ical",calendarName=Str(c,"name"),lastSyncedAt=Str(c,"fetchedAt"),lastError=lastError};}
        private static string CalendarName(string text){text=text.Replace("\r\n ","").Replace("\r\n\t","");foreach(string line in text.Replace("\r\n","\n").Split('\n'))if(line.StartsWith("X-WR-CALNAME:",StringComparison.OrdinalIgnoreCase))return line.Substring(13).Replace(@"\n"," ").Replace(@"\,",",").Replace(@"\;",";").Replace(@"\\",@"\");return "Google Calendar";}
        private async Task<string> Download(string url,int generation){
            Check(generation);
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
                if(method=="google.disconnect"){Cancel();generation=epoch;Save(null,generation);lastError="";return Status();}
                if(method=="google.cancel"){Cancel();return Status();}
                if(method=="google.push"||method=="google.update"||method=="google.create"||method=="google.delete")throw new InvalidOperationException("Google 일정은 읽기 전용입니다. Google Calendar에서 수정해 주세요.");
                if(method=="google.configure")throw new InvalidOperationException("Google Calendar는 비공개 iCal 주소로 연결하는 읽기 전용 기능입니다.");
                if(method=="google.connect"){
                    string url=Str(args,"url").Trim();if(!ValidUrl(url))throw new InvalidOperationException("Google Calendar의 ‘iCal 형식의 비공개 주소’를 붙여 넣어 주세요.");
                    Cancel();generation=epoch;await gate.WaitAsync();try{var text=await Download(url,generation);Save(Map("url",url,"ics",text,"name",CalendarName(text),"fetchedAt",DateTimeOffset.UtcNow.ToString("o")),generation);lastError="";return Status();}finally{gate.Release();}
                }
                if(method=="google.calendars"){var c=Read();return new {items=Str(c,"url")==""?new object[0]:new object[]{new {id=Identity(Str(c,"url")),summary=Str(c,"name"),primary=true,accessRole="reader"}}};}
                if(method=="google.events"){
                    await gate.WaitAsync();try{
                        Check(generation);var c=Read();string url=Str(c,"url");if(url=="")throw new InvalidOperationException("설정에서 비공개 iCal 주소를 연결해 주세요.");
                        DateTimeOffset fetched;object force;bool refresh=args.TryGetValue("force",out force)&&force is bool&&(bool)force;
                        if(refresh||!DateTimeOffset.TryParse(Str(c,"fetchedAt"),out fetched)||DateTimeOffset.UtcNow-fetched>TimeSpan.FromMinutes(5)){
                            c["ics"]=await Download(url,generation);c["name"]=CalendarName(Str(c,"ics"));c["fetchedAt"]=DateTimeOffset.UtcNow.ToString("o");Save(c,generation);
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
