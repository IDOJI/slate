using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace Slate {
    internal static class GoogleCalendarOfflineTest {
        private sealed class MemoryStore : IGoogleTokenStore {public string Json;public string Read(){return Json;}public void Write(string value){Json=value;}}
        private static readonly MemoryStore Tokens=new MemoryStore();
        private static readonly List<string> Checks=new List<string>();
        private static Dictionary<string,object> D(params object[] pairs) {var d=new Dictionary<string,object>();for(int i=0;i<pairs.Length;i+=2)d[(string)pairs[i]]=pairs[i+1];return d;}
        private static object V(Dictionary<string,object> d,string key) {object v;return d.TryGetValue(key,out v)?v:null;}
        private static Dictionary<string,object> Normalize(Repository r,object value) {return Repository.Obj(r.Json.DeserializeObject(r.Json.Serialize(value)));}
        private static void Assert(bool ok,string label) {if(!ok)throw new Exception("FAILED: "+label);Checks.Add(label);}
        private static bool Fails(Action operation,string expected="") {try{operation();return false;}catch(Exception error){return expected==""||error.Message.Contains(expected);}}
        private static Task<object> Reply(int code,Dictionary<string,object> body) {return Task.FromResult<object>(D("status",code,"body",body));}
        private static object Call(GoogleCalendarService service,string method,Dictionary<string,object> args=null) {return service.Handle(method,args??D()).GetAwaiter().GetResult();}
        private static void Seed(Repository r,string expiry="2099-01-01T00:00:00+00:00") {Tokens.Write(r.Json.Serialize(D("access_token","TEST_ACCESS_NATIVE_ONLY","refresh_token","TEST_REFRESH_NATIVE_ONLY","permissionsVersion","events-read-v1","expiresAt",expiry)));}
        private static int Main(string[] args) {
            string output=args.Length>0?Path.GetFullPath(args[0]):Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"google-offline-"+Guid.NewGuid().ToString("N"));
            try {
                Repository.CheckPath(output);Directory.CreateDirectory(output);
                Assert(GoogleCalendarService.Challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")=="E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM","RFC7636 PKCE S256 challenge");
                Assert(GoogleCalendarService.Scopes.Contains("openid email")&&GoogleCalendarService.Scopes.Split(' ').Contains("https://www.googleapis.com/auth/calendar.events.readonly")&&!GoogleCalendarService.Scopes.Split(' ').Contains("https://www.googleapis.com/auth/calendar.events"),"OAuth requests only event read scope");
                string stable=GoogleCalendarService.EventId("test-task");
                Assert(stable==GoogleCalendarService.EventId("test-task")&&stable!=GoogleCalendarService.EventId("other-task")&&System.Text.RegularExpressions.Regex.IsMatch(stable,"^[0-9a-v]{5,1024}$"),"deterministic Google-compatible event identity");
                var listener=new TcpListener(IPAddress.Loopback,0);try{listener.Start();var endpoint=(IPEndPoint)listener.LocalEndpoint;Assert(endpoint.Address.Equals(IPAddress.Loopback)&&endpoint.Port>0,"non-admin random IPv4 loopback binding");}finally{listener.Stop();}
                using(var repo=new Repository(Path.Combine(output,"data"))) {
                    string role="owner",mode="normal",pushedBody="",ifMatch="",lastUrl="";int postCount=0,patchCount=0,requestCount=0,deleteCount=0;
                    var gate=new TaskCompletionSource<object>();
                    Func<string,string,string,string,string,Task<object>> fake=(url,method,body,bearer,etag)=>{
                        requestCount++;
                        lastUrl=url;
                        if(url.EndsWith("/colors",StringComparison.Ordinal)){Assert(method=="GET"&&body==null,"color palette uses GET without a write body");return Reply(200,D("event",D("2",D("background","#dc2127")),"calendar",D("1",D("background","#16a765"))));}
                        if(mode=="pending")return gate.Task;
                        if(mode=="forbidden")return Reply(403,D("error",D("message","TEST_ACCESS_NATIVE_ONLY TEST_SECRET_NATIVE_ONLY")));
                        if(url=="https://oauth2.googleapis.com/token")return Reply(200,D("access_token","TEST_NEW_ACCESS_NATIVE_ONLY","expires_in",3600,"scope",GoogleCalendarService.Scopes));
                        if(url=="https://oauth2.googleapis.com/revoke")return Reply(mode=="revoke-fails"?503:200,D());
                        if(url.Contains("users/me/calendarList/"))return Reply(200,D("id","test-calendar","accessRole",role));
                        if(url.Contains("users/me/calendarList?"))return Reply(200,D("items",new object[]{D("id","test-calendar","summary","Test","accessRole",role)},"nextPageToken",mode=="pages"&&!url.Contains("pageToken=")?"next":""));
                        if(url.Contains("singleEvents=false")){Assert(!url.Contains("timeMin=")&&!url.Contains("orderBy="),"incremental feed excludes forbidden range parameters");return Reply(mode=="sync-expired"?410:200,D("items",new object[0],"nextSyncToken","checkpoint"));}
                        if(method=="DELETE"){deleteCount++;ifMatch=etag;return Reply(mode=="race"?412:204,D());}
                        if(mode=="recurring"&&url.Contains("/events/"))return Reply(200,D("etag","v1","recurringEventId","series"));
                        if(method=="POST") {postCount++;pushedBody=body;return Reply(mode=="duplicate"?409:200,D("id",stable,"summary","Test"));}
                        if(method=="PATCH") {patchCount++;pushedBody=body;ifMatch=etag;return Reply(mode=="race"?412:200,D("id",stable,"etag","v2"));}
                        if(url.EndsWith("/"+stable,StringComparison.Ordinal))return Reply(200,D("id",stable,"etag",mode=="conflict"?"v2":"v1","start",D("dateTime","2026-10-08T09:00:00+09:00","timeZone","Asia/Seoul"),"end",D("dateTime","2026-10-08T10:00:00+09:00"),"attendees",new object[]{D("email","fixture@example.test")},"extendedProperties",D("private",D("slateTaskId","test-task"))));
                        return Reply(200,D("items",new object[]{D("id","test-event","summary","Test","start",D("dateTime","2026-09-11T23:45:00+09:00"),"end",D("dateTime","2026-09-12T00:00:00+09:00"))}));
                    };
                    using(var service=new GoogleCalendarService(repo,fake,Tokens)) {
                        var status=Normalize(repo,Call(service,"google.status"));Assert(!(bool)status["connected"]&&!(bool)status["configured"],"initial status is disconnected and unconfigured");
                        Assert(Fails(()=>Call(service,"google.configure",D("clientId","https://evil.example","clientSecret","ignored"))),"invalid OAuth client ID rejected before storage");
                        Call(service,"google.cancel");Call(service,"google.disconnect");Assert(requestCount==0,"cancel and disconnect before configuration make no network request");
                        Call(service,"google.configure",D("clientId","test.apps.googleusercontent.com","clientSecret","TEST_SECRET_NATIVE_ONLY"));
                        string publicStatus=repo.Json.Serialize(Call(service,"google.status"));Assert(!publicStatus.Contains("clientId")&&!publicStatus.Contains("TEST_SECRET_NATIVE_ONLY"),"configuration status never returns client secret");
                        Seed(repo);publicStatus=repo.Json.Serialize(Call(service,"google.status"));Assert(publicStatus.Contains("\"connected\":true")&&!publicStatus.Contains("TEST_ACCESS_NATIVE_ONLY")&&!publicStatus.Contains("TEST_REFRESH_NATIVE_ONLY"),"connection status never returns tokens");
                        Tokens.Write(repo.Json.Serialize(D("access_token","legacy","expiresAt","2099-01-01T00:00:00Z")));var legacy=Normalize(repo,Call(service,"google.status"));Assert(!(bool)legacy["connected"]&&(bool)legacy["needsReconnect"],"unversioned grants require reconnection");Seed(repo);
                        Assert(repo.Call("settings.get",D("key","google.tokens"))==null,"new Google tokens are stored through the credential-store interface, not the repository");
                        int before=requestCount;Assert(Fails(()=>Call(service,"google.events",D("calendarId","test-calendar","timeMin","bad","timeMax","2026-09-12")))&&requestCount==before,"invalid event dates rejected without a network call");
                        var capabilities=Normalize(repo,Call(service,"google.status"));Assert((bool)capabilities["readOnly"]&&!(bool)capabilities["canCreate"]&&!(bool)capabilities["canDelete"],"connected account advertises read-only capabilities");
                        foreach(string grant in new[]{"events-read-v1","events-write-v1"}) {
                            var seeded=Repository.Obj(repo.Json.DeserializeObject(Tokens.Read()));seeded["permissionsVersion"]=grant;Tokens.Write(repo.Json.Serialize(seeded));
                            Assert((bool)Normalize(repo,Call(service,"google.status"))["connected"],"known grant remains connected: "+grant);
                            foreach(string access in new[]{"owner","writer","reader"}) {role=access;before=requestCount;
                                foreach(string write in new[]{"google.push","google.update","google.create","google.delete"})Assert(Fails(()=>Call(service,write,D()),"읽기 전용"),"write blocked: "+grant+" / "+access+" / "+write);
                                Assert(requestCount==before&&postCount==0&&patchCount==0&&deleteCount==0,"blocked commands never request or refresh credentials: "+grant+" / "+access);
                            }
                        }
                        role="owner";Seed(repo);var events=Normalize(repo,Call(service,"google.events",D("calendarId","test-calendar","timeMin","2026-09-11T00:00:00+09:00","timeMax","2026-09-12T00:00:00+09:00")));Assert(((IList)events["items"]).Count==1,"read-only account still loads events");
                        Assert(Uri.UnescapeDataString(lastUrl).Contains("htmlLink,colorId,start"),"bounded event read requests event color and original link");
                        var colors=Normalize(repo,Call(service,"google.colors"));Assert(colors.ContainsKey("event")&&colors.ContainsKey("calendar"),"read-only account receives both provider color palettes");
                        Call(service,"google.calendars");Assert(Uri.UnescapeDataString(lastUrl).Contains("summaryOverride")&&Uri.UnescapeDataString(lastUrl).Contains("colorId,backgroundColor,foregroundColor"),"calendar read requests display name and actual RGB colors");
                        var delta=Normalize(repo,Call(service,"google.changes",D("calendarId","test-calendar","syncToken","old","pageToken","next")));Assert((string)delta["nextSyncToken"]=="checkpoint","delta returns checkpoint");
                        mode="sync-expired";Assert((bool)Normalize(repo,Call(service,"google.changes",D("calendarId","test-calendar","syncToken","old")))["reset"],"expired sync token requests full refresh");
                        mode="pages";var pages=Normalize(repo,Call(service,"google.calendars"));Assert(((IList)pages["items"]).Count==2,"calendar pagination reads all pages");
                        mode="forbidden";string failure="";try{Call(service,"google.calendars");}catch(Exception error){failure=error.Message;}Assert(failure.Contains("권한")&&!failure.Contains("TEST_ACCESS_NATIVE_ONLY")&&!failure.Contains("TEST_SECRET_NATIVE_ONLY"),"provider error payloads do not leak account or credential strings");
                        mode="normal";Seed(repo,"2000-01-01T00:00:00+00:00");Call(service,"google.calendars");string saved=Tokens.Read();Assert(saved.Contains("TEST_NEW_ACCESS_NATIVE_ONLY")&&saved.Contains("TEST_REFRESH_NATIVE_ONLY"),"expired access token refresh preserves the existing refresh token");
                        mode="revoke-fails";before=requestCount;var disconnected=Normalize(repo,Call(service,"google.disconnect"));Assert(!(bool)disconnected["connected"]&&Tokens.Read()=="{}"&&requestCount==before,"disconnect clears only this device without revoking other devices");
                        Seed(repo);Call(service,"google.configure",D("clientId","different.apps.googleusercontent.com"));Assert(Tokens.Read()=="{}","switching OAuth client clears the previous local connection");
                        Seed(repo);mode="pending";var operation=service.Handle("google.calendars",D());service.Dispose();gate.SetResult(D("status",200,"body",D("items",new object[0])));Assert(Fails(()=>operation.GetAwaiter().GetResult(),"취소"),"disposed service rejects late API responses before repo access");
                    }
                }
                File.WriteAllText(Path.Combine(output,"google-offline-report.json"),new JavaScriptSerializer().Serialize(new {passed=true,count=Checks.Count,checks=Checks,liveGoogleTested=false,network="mock transport; loopback bind only"}),new UTF8Encoding(false));
                Console.WriteLine("Google offline checks passed: "+Checks.Count);return 0;
            } catch(Exception error) {Directory.CreateDirectory(output);File.WriteAllText(Path.Combine(output,"google-offline-report.json"),new JavaScriptSerializer().Serialize(new {passed=false,count=Checks.Count,checks=Checks,error=error.Message,liveGoogleTested=false}),new UTF8Encoding(false));Console.Error.WriteLine(error.Message);return 1;}
        }
    }
}
