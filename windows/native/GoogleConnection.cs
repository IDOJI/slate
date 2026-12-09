using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Slate {
    // Preserve the existing iCal connection while offering an explicit account mode.
    internal sealed class GoogleConnection : IDisposable {
        private readonly Repository repo;private readonly IcalCalendarService ical;private readonly GoogleCalendarService oauth;
        internal GoogleConnection(Repository repository,Func<string,Task<string>> icalTransport=null,IGoogleTokenStore tokenStore=null,Func<string,string,string,string,string,Task<object>> oauthTransport=null){repo=repository;ical=new IcalCalendarService(repo,icalTransport);oauth=new GoogleCalendarService(repo,oauthTransport,tokenStore);}
        private bool AccountMode(){return (repo.Call("settings.get",new Dictionary<string,object>{{"key","google.connectionMode"}}) as string)=="oauth";}
        private bool Multiple(){return (repo.Call("settings.get",new Dictionary<string,object>{{"key","google.multiCalendar"}}) as string)=="true";}
        private Dictionary<string,object> Object(object value){return Repository.Obj(repo.Json.DeserializeObject(repo.Json.Serialize(value)));}
        private static bool Flag(Dictionary<string,object> value,string key){object raw;return value.TryGetValue(key,out raw)&&raw is bool&&(bool)raw;}
        private void Mode(string value){repo.Call("settings.set",new Dictionary<string,object>{{"key","google.connectionMode"},{"value",value}});}
        internal async Task<object> Handle(string method,Dictionary<string,object> args){
            if(method.StartsWith("google.sharing.",StringComparison.Ordinal))return new GoogleCalendarSharing(repo,ical).Handle(method,args);
            if(method=="google.oauth.configure"){
                using(var picker=new OpenFileDialog{Title="Google Desktop OAuth JSON 선택 (C: / D:)",Filter="Google OAuth JSON (*.json)|*.json",InitialDirectory=Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments)}){
                    if(picker.ShowDialog()!=DialogResult.OK)return await Handle("google.status",args);
                    string path=Path.GetFullPath(picker.FileName);
                    Repository.CheckPath(path);if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new InvalidOperationException("연결 파일 대신 C: 또는 D:의 일반 JSON 파일을 선택해 주세요.");
                    if(new FileInfo(path).Length>65536)throw new InvalidOperationException("OAuth JSON 파일이 너무 큽니다.");
                    Dictionary<string,object> installed;
                    try{var root=Repository.Obj(repo.Json.DeserializeObject(File.ReadAllText(path)));object raw;if(!root.TryGetValue("installed",out raw))throw new Exception();installed=Repository.Obj(raw);}catch{throw new InvalidOperationException("Google Cloud에서 다운로드한 데스크톱 앱 OAuth JSON을 선택해 주세요.");}
                    object id,secret;await oauth.Handle("google.configure",new Dictionary<string,object>{{"clientId",installed.TryGetValue("client_id",out id)?id:null},{"clientSecret",installed.TryGetValue("client_secret",out secret)?secret:null}});
                }
                return await Handle("google.status",args);
            }
            if(method=="google.oauth.connect"){var result=await oauth.Handle("google.connect",args);if(Flag(Object(await ical.Handle("google.status",args)),"connected"))repo.Call("settings.set",new Dictionary<string,object>{{"key","google.multiCalendar"},{"value","true"}});Mode("oauth");return result;}
            if(method=="google.oauth.disconnect"){await oauth.Handle("google.disconnect",args);return await Handle("google.status",args);}
            if(method=="google.oauth.cancel"){oauth.CancelConnection();return await Handle("google.status",args);}
            if(method=="google.useIcal"){oauth.CancelConnection();Mode("ical");return await Handle("google.status",args);}
            if(method=="google.status"){
                object account;
                try{account=await oauth.Handle(method,args);}catch{account=new {mode="oauth",configured=false,connected=false,connecting=false,developerSettings=Environment.GetEnvironmentVariable("SLATE_DEVELOPER_SETTINGS")=="1",lastError="Google 계정 연결 정보를 읽지 못했습니다. 비공개 iCal 주소 연결은 사용할 수 있습니다."};}
                var feed=Object(await ical.Handle(method,args));var accountState=Object(account);bool accountConnected=AccountMode()&&Flag(accountState,"connected");
                var combined=Object(AccountMode()?account:(object)feed);
                if(Multiple()){
                    combined=accountConnected?Object(account):feed;combined["mode"]=accountConnected&&Flag(feed,"connected")?"mixed":accountConnected?"oauth":"ical";
                    combined["connected"]=accountConnected||Flag(feed,"connected");combined["incrementalSync"]=accountConnected&&Flag(accountState,"incrementalSync");combined["connecting"]=AccountMode()&&Flag(accountState,"connecting");
                }
                combined["multiCalendar"]=true;combined["icalConnected"]=Flag(feed,"connected");combined["readOnly"]=true;combined["canCreate"]=false;combined["canDelete"]=false;combined["oauth"]=account;return combined;
            }
            if(method=="google.connect"){
                var result=Object(await ical.Handle(method,args));object raw;bool add=args.TryGetValue("add",out raw)&&raw is bool&&(bool)raw;
                if(add)repo.Call("settings.set",new Dictionary<string,object>{{"key","google.multiCalendar"},{"value","true"}});else{oauth.CancelConnection();Mode("ical");}
                var status=Object(await Handle("google.status",args));if(add){status["calendarId"]=result["calendarId"];status["added"]=result["added"];}return status;
            }
            string calendarId;object identity;calendarId=args.TryGetValue("calendarId",out identity)?identity as string:"";
            if((method=="google.events"||method=="google.disconnect")&&calendarId!=null&&calendarId.StartsWith("ical-",StringComparison.Ordinal))return await ical.Handle(method,args);
            if(method=="google.calendars"&&Multiple()){
                var result=Object(await ical.Handle(method,args));var items=new List<object>();foreach(object item in (IList)result["items"])items.Add(item);
                bool available=false;try{available=AccountMode()&&Flag(Object(await oauth.Handle("google.status",args)),"connected");}catch{}
                if(available){var account=Object(await oauth.Handle(method,args));foreach(object item in (IList)account["items"]){var row=Object(item);row["source"]="oauth";items.Add(row);}}
                return new {items=items};
            }
            return AccountMode()?await oauth.Handle(method,args):await ical.Handle(method,args);
        }
        public void Dispose(){ical.Dispose();oauth.Dispose();}
    }
}
