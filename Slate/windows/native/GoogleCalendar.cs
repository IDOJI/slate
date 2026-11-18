using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Slate {
    // OAuth tokens stay in Windows Credential Manager, outside the WebView bridge.
    internal sealed partial class GoogleCalendarService : IDisposable {
        private const string Auth="https://accounts.google.com/o/oauth2/v2/auth";
        private const string Token="https://oauth2.googleapis.com/token";
        private const string Revoke="https://oauth2.googleapis.com/revoke";
        private const string Api="https://www.googleapis.com/calendar/v3/";
        private const string UserInfo="https://openidconnect.googleapis.com/v1/userinfo";
        internal const string Scopes="openid email https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.readonly";
        private readonly Repository repo;
        private readonly Func<string,string,string,string,string,Task<object>> testTransport;
        private readonly HashSet<HttpWebRequest> requests=new HashSet<HttpWebRequest>();
        private readonly SemaphoreSlim refreshLock=new SemaphoreSlim(1,1);
        private TcpListener listener;
        private bool disposed,connecting,needsReconnect;
        private readonly IGoogleTokenStore tokenStore;
        private int epoch;
        private string lastError="";
        internal GoogleCalendarService(Repository repository,Func<string,string,string,string,string,Task<object>> transport=null,IGoogleTokenStore store=null) { repo=repository;testTransport=transport;tokenStore=store??new GoogleTokenStore(repository.DatabasePath); }
        private sealed class SafeError : Exception { internal SafeError(string message):base(message) {} }
        private sealed class Response { internal int Code; internal Dictionary<string,object> Data; }
        private static Dictionary<string,object> Map(params object[] pairs) { var d=new Dictionary<string,object>();for(int i=0;i<pairs.Length;i+=2)d[(string)pairs[i]]=pairs[i+1];return d; }
        private static object Value(Dictionary<string,object> d,string key) { object value;return d!=null&&d.TryGetValue(key,out value)?value:null; }
        private static string Str(Dictionary<string,object> d,string key) { return Value(d,key) as string??""; }
        private static Dictionary<string,object> Obj(object value) { return value as Dictionary<string,object>??new Dictionary<string,object>(); }
        private void Check(int generation) { if(disposed||generation!=epoch)throw new OperationCanceledException(); }
        private Dictionary<string,object> Read(string key) { Check(epoch);string value;if(key=="google.tokens"){value=tokenStore.Read();if(value==null){value=repo.Call("settings.get",Map("key",key)) as string;if(!String.IsNullOrEmpty(value)){tokenStore.Write(value);if(tokenStore.Read()!=value)throw new SafeError("Windows 자격 증명 저장을 확인하지 못했습니다.");}}}else value=repo.Call("settings.get",Map("key",key)) as string;return String.IsNullOrEmpty(value)?Map():Obj(repo.Json.DeserializeObject(value)); }
        private void Save(string key,Dictionary<string,object> value,int generation) { Check(generation);if(key=="google.tokens"){tokenStore.Write(repo.Json.Serialize(value??Map()));return;}repo.Call("settings.set",Map("key",key,"value",value==null?null:repo.Json.Serialize(value))); }
        private Dictionary<string,object> Config() {
            var saved=Read("google.config");if(ValidClient(Str(saved,"clientId")))return saved;
            using(var stream=typeof(GoogleCalendarService).Assembly.GetManifestResourceStream("Slate.GoogleOAuth")) {
                if(stream!=null)using(var reader=new StreamReader(stream)) {var installed=Obj(Value(Obj(repo.Json.DeserializeObject(reader.ReadToEnd())),"installed"));return Map("clientId",Str(installed,"client_id"),"clientSecret",Str(installed,"client_secret"));}
            }
            return Read("google.config");
        }
        private static bool CanRead(Dictionary<string,object> token) {string version=Str(token,"permissionsVersion");return version=="events-read-v1"||version=="events-write-v1";}
        private object Status() { var config=Config();var token=Read("google.tokens");bool stored=Str(token,"refresh_token")!=""||Str(token,"access_token")!="",read=CanRead(token);return new {mode="oauth",configured=ValidClient(Str(config,"clientId")),connected=stored&&read&&!needsReconnect,readOnly=true,canCreate=false,canDelete=false,developerSettings=Environment.GetEnvironmentVariable("SLATE_DEVELOPER_SETTINGS")=="1",incrementalSync=true,needsReconnect=needsReconnect||(stored&&!read),accountEmail=Str(token,"accountEmail")!=""?Str(token,"accountEmail"):Str(Read("google.account"),"email"),connecting=connecting,lastError=lastError}; }
        private static bool ValidClient(string id) { return id.EndsWith(".apps.googleusercontent.com",StringComparison.Ordinal)&&id.Length<250&&System.Text.RegularExpressions.Regex.IsMatch(id,"^[A-Za-z0-9._-]+$"); }

        internal async Task<object> Handle(string method,Dictionary<string,object> args) {
            Check(epoch);int generation=epoch;
            try {
                if(method!="google.status")lastError="";
                switch(method) {
                    case "google.status": return Status();
                    case "google.configure": {
                        string id=Str(args,"clientId").Trim(),secret=Str(args,"clientSecret").Trim();
                        if(!ValidClient(id)||secret.Length>500)throw new SafeError("Google Cloud에서 만든 데스크톱 앱 OAuth 클라이언트 ID를 입력해 주세요.");
                        var old=Read("google.config");if(connecting)throw new SafeError("진행 중인 Google 연결을 취소한 뒤 설정을 바꿔 주세요.");
                        if(Str(old,"clientId")!=id) { epoch++;generation=epoch;Save("google.tokens",null,generation); }
                        if(secret==""&&Str(old,"clientId")==id)secret=Str(old,"clientSecret");
                        Save("google.config",Map("clientId",id,"clientSecret",secret),generation);needsReconnect=false;lastError="";return Status();
                    }
                    case "google.connect": {
                        var config=Config();if(!ValidClient(Str(config,"clientId")))throw new SafeError("이 빌드에는 Google 계정 연결 설정이 아직 포함되지 않았습니다. 앱 제작자가 Desktop app OAuth 설정을 포함해 업데이트해야 합니다.");
                        Cancel();connecting=true;lastError="";generation=epoch;
                        BeginAuthorization(config,generation);return Status();
                    }
                    case "google.cancel": Cancel();lastError="";return Status();
                    case "google.disconnect": {
                        Cancel();generation=epoch;Save("google.tokens",null,generation);Save("google.account",null,generation);needsReconnect=false;lastError="";
                        return Status();
                    }
                    case "google.colors": {
                        string token=await AccessToken(generation);var response=await Request(Api+"colors","GET",null,token,generation);Check(generation);RequireSuccess(response);return response.Data;
                    }
                    case "google.calendars": return await Pages("users/me/calendarList?maxResults=250&fields="+Uri.EscapeDataString("items(id,summary,summaryOverride,primary,accessRole,timeZone,colorId,backgroundColor,foregroundColor),nextPageToken"),generation);
                    case "google.events": {
                        string calendar=CalendarId(args),min=Str(args,"timeMin"),max=Str(args,"timeMax");DateTimeOffset from,to;
                        if(!DateTimeOffset.TryParse(min,CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out from)||!DateTimeOffset.TryParse(max,CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out to)||to<=from||(to-from).TotalHours>48)throw new SafeError("Google 일정을 읽을 날짜 범위가 올바르지 않습니다.");
                        return await Pages("calendars/"+Uri.EscapeDataString(calendar)+"/events?singleEvents=true&orderBy=startTime&showDeleted=false&maxResults=2500&timeMin="+Uri.EscapeDataString(min)+"&timeMax="+Uri.EscapeDataString(max)+"&fields="+Uri.EscapeDataString("items(id,etag,summary,description,htmlLink,colorId,start,end,status,recurringEventId,originalStartTime,extendedProperties),nextPageToken,timeZone"),generation);
                    }
                    case "google.update":
                    case "google.push":
                    case "google.create":
                    case "google.delete": throw new SafeError("Google 일정은 읽기 전용입니다. Google Calendar에서 수정해 주세요.");
                    case "google.changes": return await Changes(args,generation);
                    default: throw new SafeError("지원하지 않는 Google Calendar 요청입니다.");
                }
            } catch(OperationCanceledException) { throw new Exception("Google Calendar 작업이 취소되었습니다."); }
            catch(SafeError error) { lastError=error.Message;throw; }
            catch { throw new Exception("Google Calendar 요청을 완료하지 못했습니다. 연결 설정과 인터넷 상태를 확인해 주세요."); }
        }

        private string CalendarId(Dictionary<string,object> args) { string id=Str(args,"calendarId");if(id==""||id.Length>1000||id.IndexOfAny(new char[]{'\r','\n'})>=0)throw new SafeError("캘린더를 선택해 주세요.");return id; }
        internal void CancelConnection() { Cancel();lastError=""; }
        private void Cancel() { epoch++;connecting=false;if(listener!=null){listener.Stop();listener=null;}lock(requests){foreach(var request in requests)request.Abort();} }
        public void Dispose() { if(disposed)return;disposed=true;Cancel(); }
        private static string RandomUrl(int bytes) { var buffer=new byte[bytes];using(var rng=RandomNumberGenerator.Create())rng.GetBytes(buffer);return Url64(buffer); }
        private static string Url64(byte[] value) { return Convert.ToBase64String(value).TrimEnd('=').Replace('+','-').Replace('/','_'); }
        internal static string Challenge(string verifier) { using(var sha=SHA256.Create())return Url64(sha.ComputeHash(Encoding.ASCII.GetBytes(verifier))); }
        private static bool EqualState(string left,string right) { int difference=left.Length^right.Length;for(int i=0;i<Math.Min(left.Length,right.Length);i++)difference|=left[i]^right[i];return difference==0; }
        private static string Form(Dictionary<string,object> values) { var output=new List<string>();foreach(var item in values)output.Add(Uri.EscapeDataString(item.Key)+"="+Uri.EscapeDataString(Convert.ToString(item.Value,CultureInfo.InvariantCulture)));return String.Join("&",output); }

        private async void BeginAuthorization(Dictionary<string,object> config,int generation) {
            TcpListener local=null;
            try {
                string verifier=RandomUrl(32),state=RandomUrl(32);
                local=new TcpListener(IPAddress.Loopback,0);local.Start();listener=local;
                string redirect="http://127.0.0.1:"+((IPEndPoint)local.LocalEndpoint).Port+"/";
                string address=Auth+"?"+Form(Map("client_id",Str(config,"clientId"),"redirect_uri",redirect,"response_type","code","scope",Scopes,"state",state,"code_challenge",Challenge(verifier),"code_challenge_method","S256","access_type","offline","prompt","consent"));
                Check(generation);
                Process.Start(new ProcessStartInfo {FileName=address,UseShellExecute=true});
                DateTime expires=DateTime.UtcNow.AddMinutes(3);string code=null;
                while(code==null) {
                    var accept=local.AcceptTcpClientAsync();
                    if(await Task.WhenAny(accept,Task.Delay(Math.Max(1,(int)(expires-DateTime.UtcNow).TotalMilliseconds)))!=accept)throw new SafeError("Google 연결 시간이 지났습니다. 다시 연결해 주세요.");
                    using(var client=await accept) {
                        Check(generation);var stream=client.GetStream();client.ReceiveTimeout=5000;client.SendTimeout=5000;
                        var bytes=new byte[16384];int used=0;
                        while(used<bytes.Length) {
                            Check(generation);if(DateTime.UtcNow>expires)throw new SafeError("Google 연결 시간이 지났습니다. 다시 연결해 주세요.");
                            var reading=stream.ReadAsync(bytes,used,bytes.Length-used);
                            if(await Task.WhenAny(reading,Task.Delay(5000))!=reading)break;
                            int count=await reading;Check(generation);if(DateTime.UtcNow>expires)throw new SafeError("Google 연결 시간이 지났습니다. 다시 연결해 주세요.");if(count==0)break;used+=count;if(Encoding.ASCII.GetString(bytes,0,used).Contains("\r\n\r\n"))break;
                        }
                        string request=Encoding.ASCII.GetString(bytes,0,used),first=request.Split(new string[]{"\r\n"},StringSplitOptions.None)[0];
                        string[] pieces=first.Split(' ');Uri callback;
                        bool valid=pieces.Length==3&&pieces[0]=="GET"&&pieces[1].StartsWith("/?",StringComparison.Ordinal)&&Uri.TryCreate(redirect.TrimEnd('/')+pieces[1],UriKind.Absolute,out callback);
                        var values=new Dictionary<string,string>();
                        if(valid) { foreach(string pair in pieces[1].Substring(2).Split('&')) { int split=pair.IndexOf('=');if(split>0)values[Uri.UnescapeDataString(pair.Substring(0,split))]=Uri.UnescapeDataString(pair.Substring(split+1).Replace('+',' ')); } }
                        string received;valid=valid&&values.TryGetValue("state",out received)&&EqualState(state,received);
                        string page=valid?"Google 연결 응답을 받았습니다. Slate 앱으로 돌아가세요.":"올바르지 않은 연결 응답입니다. Slate에서 다시 연결해 주세요.";
                        byte[] body=Encoding.UTF8.GetBytes("<!doctype html><meta charset=utf-8><title>Slate</title><p>"+page+"</p>");
                        byte[] header=Encoding.ASCII.GetBytes("HTTP/1.1 "+(valid?"200 OK":"400 Bad Request")+"\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'\r\nConnection: close\r\nContent-Length: "+body.Length+"\r\n\r\n");
                        await stream.WriteAsync(header,0,header.Length);await stream.WriteAsync(body,0,body.Length);Check(generation);
                        if(!valid)continue;
                        if(values.ContainsKey("error"))throw new SafeError("Google 계정 연결을 승인하지 않았습니다.");
                        if(!values.TryGetValue("code",out code)||code.Length>4096)throw new SafeError("Google 인증 코드가 올바르지 않습니다.");
                    }
                }
                local.Stop();if(listener==local)listener=null;
                var exchange=Map("client_id",Str(config,"clientId"),"code",code,"code_verifier",verifier,"redirect_uri",redirect,"grant_type","authorization_code");
                if(Str(config,"clientSecret")!="")exchange["client_secret"]=Str(config,"clientSecret");
                var response=await Request(Token,"POST",Form(exchange),null,generation);Check(generation);
                if(response.Code>=400||Str(response.Data,"access_token")=="")throw new SafeError("Google 연결을 완료하지 못했습니다. 앱 연결 설정과 Google 테스트 사용자 등록을 확인해 주세요.");
                var profile=await Request(UserInfo,"GET",null,Str(response.Data,"access_token"),generation);Check(generation);RequireSuccess(profile);
                response.Data["accountEmail"]=Str(profile.Data,"email");
                StoreTokens(response.Data,Map(),generation);Save("google.config",config,generation);needsReconnect=false;connecting=false;lastError="";
            } catch(OperationCanceledException) {} catch(Exception error) { if(!disposed&&generation==epoch){connecting=false;lastError=error is SafeError?error.Message:"Google 연결을 완료하지 못했습니다. 브라우저와 연결 설정을 확인해 주세요.";} }
            finally { if(local!=null)local.Stop();if(listener==local)listener=null; }
        }

        private void StoreTokens(Dictionary<string,object> response,Dictionary<string,object> previous,int generation) {
            Check(generation);string refresh=Str(response,"refresh_token");if(refresh=="")refresh=Str(previous,"refresh_token");
            double seconds; if(!Double.TryParse(Convert.ToString(Value(response,"expires_in"),CultureInfo.InvariantCulture),out seconds)||seconds<1)seconds=3600;
            string granted=Str(response,"scope");string[] scopes=granted.Split(' ');bool events=Array.IndexOf(scopes,"https://www.googleapis.com/auth/calendar.events.readonly")>=0||Array.IndexOf(scopes,"https://www.googleapis.com/auth/calendar.events")>=0;
            if((previous.Count==0&&(granted==""||refresh==""))||(granted!=""&&(!events||Array.IndexOf(scopes,"https://www.googleapis.com/auth/calendar.calendarlist.readonly")<0)))throw new SafeError("Google 일정 조회 권한을 승인해 주세요.");
            Save("google.tokens",Map("accountEmail",Str(response,"accountEmail")!=""?Str(response,"accountEmail"):Str(previous,"accountEmail"),"access_token",Str(response,"access_token"),"refresh_token",refresh,"permissionsVersion","events-read-v1","expiresAt",DateTimeOffset.UtcNow.AddSeconds(seconds-60).ToString("o",CultureInfo.InvariantCulture)),generation);
        }
        private async Task<string> AccessToken(int generation) {
            await refreshLock.WaitAsync();
            try {
                Check(generation);if(connecting)throw new SafeError("Google 계정 연결이 끝난 뒤 다시 시도해 주세요.");var tokens=Read("google.tokens");DateTimeOffset expiry;
                if(!CanRead(tokens))throw new SafeError("일정 조회 권한으로 Google 계정을 다시 연결해 주세요.");
                if(Str(tokens,"access_token")!=""&&DateTimeOffset.TryParse(Str(tokens,"expiresAt"),out expiry)&&expiry>DateTimeOffset.UtcNow)return Str(tokens,"access_token");
                if(Str(tokens,"refresh_token")=="")throw new SafeError("Google Calendar를 먼저 연결해 주세요.");
                var config=Config();var values=Map("client_id",Str(config,"clientId"),"refresh_token",Str(tokens,"refresh_token"),"grant_type","refresh_token");if(Str(config,"clientSecret")!="")values["client_secret"]=Str(config,"clientSecret");
                var response=await Request(Token,"POST",Form(values),null,generation);Check(generation);
                if(response.Code>=400||Str(response.Data,"access_token")==""){if(response.Code==400||response.Code==401)needsReconnect=true;throw new SafeError("Google 연결을 갱신하지 못했습니다. 설정에서 다시 연결해 주세요.");}
                StoreTokens(response.Data,tokens,generation);return Str(response.Data,"access_token");
            } finally {refreshLock.Release();}
        }
        private async Task<object> Pages(string path,int generation) {
            string token=await AccessToken(generation),page="",zone="";var items=new List<object>();
            for(int n=0;n<10;n++) {
                var response=await Request(Api+path+(page==""?"":"&pageToken="+Uri.EscapeDataString(page)),"GET",null,token,generation);Check(generation);RequireSuccess(response);
                var batch=Value(response.Data,"items") as IList;if(batch!=null)foreach(object item in batch)items.Add(item);
                zone=Str(response.Data,"timeZone");page=Str(response.Data,"nextPageToken");if(page=="")return new {items=items,timeZone=zone};
                if(items.Count>10000)break;
            }
            throw new SafeError("Google 일정이 너무 많습니다. 다른 캘린더 또는 날짜를 선택해 주세요.");
        }
        internal static string EventId(string taskId) { using(var sha=SHA256.Create())return "slate"+BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(taskId))).Replace("-","").ToLowerInvariant(); }
        private async Task<object> UpdateEvent(Dictionary<string,object> args,int generation) {
            string calendar=CalendarId(args),id=Str(args,"eventId"),etag=Str(args,"etag");
            if(!System.Text.RegularExpressions.Regex.IsMatch(id,"^[A-Za-z0-9_-]{1,1024}$")||etag.Length<1||etag.Length>1024||etag.IndexOfAny(new char[]{'\r','\n'})>=0)throw new SafeError("최신 Google 일정을 다시 불러온 뒤 수정해 주세요.");
            string token=await AccessToken(generation),path=Api+"calendars/"+Uri.EscapeDataString(calendar);
            var permission=await Request(Api+"users/me/calendarList/"+Uri.EscapeDataString(calendar),"GET",null,token,generation);RequireSuccess(permission);
            string role=Str(permission.Data,"accessRole");if(role!="owner"&&role!="writer")throw new SafeError("이 캘린더는 읽기 전용입니다.");
            var original=await Request(path+"/events/"+Uri.EscapeDataString(id),"GET",null,token,generation);RequireSuccess(original);
            if(Str(original.Data,"etag")!=etag)throw new SafeError("다른 곳에서 이 일정이 변경되었습니다. 새로고침 후 다시 수정해 주세요.");
            if(original.Data.ContainsKey("recurrence")||original.Data.ContainsKey("recurringEventId"))throw new SafeError("반복 일정은 Google Calendar에서 변경해 주세요.");
            var changes=Obj(Value(args,"changes"));var patch=Map();
            foreach(string key in changes.Keys)if(key!="title"&&key!="notes"&&key!="start"&&key!="end")throw new SafeError("지원하지 않는 일정 수정입니다.");
            foreach(string key in new string[]{"title","notes"})if(changes.ContainsKey(key)){string value=Value(changes,key) as string;if(value==null||value.Length>(key=="title"?500:50000)||(key=="title"&&String.IsNullOrWhiteSpace(value)))throw new SafeError("일정 제목 또는 내용이 올바르지 않습니다.");patch[key=="title"?"summary":"description"]=value;}
            if(changes.ContainsKey("start")||changes.ContainsKey("end")){
                DateTimeOffset start,end;if(!DateTimeOffset.TryParse(Str(changes,"start"),CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out start)||!DateTimeOffset.TryParse(Str(changes,"end"),CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out end)||end<=start||(end-start).TotalHours>48||Str(Obj(Value(original.Data,"start")),"date")!="")throw new SafeError("시간이 있는 일정의 시작·종료 시간을 확인해 주세요.");
                var a=Map("dateTime",start.ToString("o",CultureInfo.InvariantCulture));var b=Map("dateTime",end.ToString("o",CultureInfo.InvariantCulture));string zone=Str(Obj(Value(original.Data,"start")),"timeZone");if(zone!=""){a["timeZone"]=zone;b["timeZone"]=zone;}patch["start"]=a;patch["end"]=b;
            }
            if(patch.Count==0)throw new SafeError("수정할 내용을 입력해 주세요.");
            // Patch only editable fields, preserving guests, reminders and conference data.
            var response=await Request(path+"/events/"+Uri.EscapeDataString(id)+"?sendUpdates=none&conferenceDataVersion=1","PATCH",repo.Json.Serialize(patch),token,generation,etag);RequireSuccess(response);return response.Data;
        }
        private void RequireSuccess(Response response) { if(response.Code==412)throw new SafeError("다른 곳에서 이 일정이 변경되었습니다. 새로고침 후 다시 수정해 주세요.");if(response.Code==401){needsReconnect=true;throw new SafeError("Google 연결이 만료되었습니다. 다시 연결해 주세요.");}if(response.Code==403)throw new SafeError("캘린더 접근 권한이 없습니다. API 사용 설정과 선택한 캘린더의 권한을 확인해 주세요.");if(response.Code>=400)throw new SafeError("Google Calendar 요청에 실패했습니다. 잠시 후 다시 시도해 주세요. (HTTP "+response.Code+")"); }
        private async Task<Response> Request(string url,string method,string body,string bearer,int generation,string etag=null) {
            Check(generation);Uri uri;if(!Uri.TryCreate(url,UriKind.Absolute,out uri)||uri.Scheme!="https"||!(url.StartsWith(Api,StringComparison.Ordinal)||url==Token||url==Revoke||url==UserInfo))throw new SafeError("허용하지 않는 Google 주소입니다.");
            if(url.StartsWith(Api,StringComparison.Ordinal)&&method!="GET"&&method!="PATCH"&&method!="POST"&&method!="DELETE")throw new SafeError("지원하지 않는 Google Calendar 요청입니다.");
            if(testTransport!=null) {var mock=Obj(await testTransport(url,method,body,bearer,etag));Check(generation);int status=Convert.ToInt32(Value(mock,"status"));return new Response {Code=status,Data=status>=400?Map():Obj(Value(mock,"body"))};}
            ServicePointManager.SecurityProtocol|=SecurityProtocolType.Tls12;
            var request=(HttpWebRequest)WebRequest.Create(uri);request.Method=method;request.AllowAutoRedirect=false;request.Timeout=20000;request.ReadWriteTimeout=20000;
            if(bearer!=null)request.Headers[HttpRequestHeader.Authorization]="Bearer "+bearer;
            if(etag!=null)request.Headers["If-Match"]=etag;
            lock(requests)requests.Add(request);
            using(var deadline=new System.Threading.Timer(delegate{request.Abort();},null,20000,Timeout.Infinite)) {
                try {
                    if(body!=null) {byte[] data=Encoding.UTF8.GetBytes(body);request.ContentType=url==Token||url==Revoke?"application/x-www-form-urlencoded":"application/json; charset=utf-8";request.ContentLength=data.Length;using(var output=await request.GetRequestStreamAsync()){await output.WriteAsync(data,0,data.Length);}Check(generation);}
                    HttpWebResponse response;
                    try {response=(HttpWebResponse)await request.GetResponseAsync();}
                    catch(WebException error) {response=error.Response as HttpWebResponse;if(response==null){Check(generation);throw new SafeError("Google 서버에 연결하지 못했습니다. 인터넷 상태를 확인해 주세요.");}}
                    using(response)using(var input=response.GetResponseStream())using(var memory=new MemoryStream()) {
                        var buffer=new byte[8192];int count;while((count=await input.ReadAsync(buffer,0,buffer.Length))>0){if(memory.Length+count>16*1024*1024)throw new SafeError("Google 응답이 너무 큽니다.");memory.Write(buffer,0,count);}Check(generation);
                        string json=Encoding.UTF8.GetString(memory.ToArray());Dictionary<string,object> parsed=Map();
                        // Error payloads can contain account data; never pass them to WebView or logs.
                        if((int)response.StatusCode<400&&json!="")parsed=Obj(repo.Json.DeserializeObject(json));
                        return new Response {Code=(int)response.StatusCode,Data=parsed};
                    }
                } finally {lock(requests)requests.Remove(request);}
            }
        }
    }
}
