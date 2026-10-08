using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Slate {
    // Preserve the existing iCal connection while offering an explicit account mode.
    internal sealed class GoogleConnection : IDisposable {
        private readonly Repository repo;private readonly IcalCalendarService ical;private readonly GoogleCalendarService oauth;
        internal GoogleConnection(Repository repository){repo=repository;ical=new IcalCalendarService(repo);oauth=new GoogleCalendarService(repo);}
        private bool AccountMode(){return (repo.Call("settings.get",new Dictionary<string,object>{{"key","google.connectionMode"}}) as string)=="oauth";}
        private void Mode(string value){repo.Call("settings.set",new Dictionary<string,object>{{"key","google.connectionMode"},{"value",value}});}
        internal async Task<object> Handle(string method,Dictionary<string,object> args){
            if(method=="google.oauth.configure"){
                using(var picker=new OpenFileDialog{Title="Google Desktop OAuth JSON 선택 (C:)",Filter="Google OAuth JSON (*.json)|*.json",InitialDirectory=Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments)}){
                    if(picker.ShowDialog()!=DialogResult.OK)return await Handle("google.status",args);
                    string path=Path.GetFullPath(picker.FileName);if(!path.StartsWith("C:\\",StringComparison.OrdinalIgnoreCase))throw new InvalidOperationException("C:에 복사한 JSON 파일을 선택해 주세요.");
                    Repository.CheckPath(path);if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new InvalidOperationException("연결 파일 대신 C:의 일반 JSON 파일을 선택해 주세요.");
                    if(new FileInfo(path).Length>65536)throw new InvalidOperationException("OAuth JSON 파일이 너무 큽니다.");
                    Dictionary<string,object> installed;
                    try{var root=Repository.Obj(repo.Json.DeserializeObject(File.ReadAllText(path)));object raw;if(!root.TryGetValue("installed",out raw))throw new Exception();installed=Repository.Obj(raw);}catch{throw new InvalidOperationException("Google Cloud에서 다운로드한 데스크톱 앱 OAuth JSON을 선택해 주세요.");}
                    object id,secret;await oauth.Handle("google.configure",new Dictionary<string,object>{{"clientId",installed.TryGetValue("client_id",out id)?id:null},{"clientSecret",installed.TryGetValue("client_secret",out secret)?secret:null}});
                }
                return await Handle("google.status",args);
            }
            if(method=="google.oauth.connect"){var result=await oauth.Handle("google.connect",args);Mode("oauth");return result;}
            if(method=="google.oauth.cancel"){await oauth.Handle("google.cancel",args);return await Handle("google.status",args);}
            if(method=="google.useIcal"){await oauth.Handle("google.cancel",args);Mode("ical");return await Handle("google.status",args);}
            if(method=="google.status"){
                var account=await oauth.Handle(method,args);var state=AccountMode()?account:await ical.Handle(method,args);
                var combined=Repository.Obj(repo.Json.DeserializeObject(repo.Json.Serialize(state)));combined["oauth"]=account;return combined;
            }
            if(method=="google.connect"){var result=await ical.Handle(method,args);Mode("ical");return result;}
            return AccountMode()?await oauth.Handle(method,args):await ical.Handle(method,args);
        }
        public void Dispose(){ical.Dispose();oauth.Dispose();}
    }
}
