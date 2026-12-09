using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Slate {
    // Only encrypted documents leave the trusted local bridge. OAuth grants and
    // downloaded event caches are deliberately absent from the sharing snapshot.
    internal sealed class GoogleCalendarSharing {
        private readonly Repository repo;private readonly IcalCalendarService ical;
        private const string Key="google.sharing.private";
        internal GoogleCalendarSharing(Repository repository,IcalCalendarService service){repo=repository;ical=service;}
        private static Dictionary<string,object> Map(params object[] pairs){var d=new Dictionary<string,object>();for(int i=0;i<pairs.Length;i+=2)d[(string)pairs[i]]=pairs[i+1];return d;}
        private static string Str(Dictionary<string,object> d,string key){object value;return d.TryGetValue(key,out value)?value as string??"":"";}
        private object Setting(string key){return repo.Call("settings.get",Map("key",key));}
        private object Parse(string key,object fallback){var text=Setting(key) as string;return String.IsNullOrEmpty(text)?fallback:repo.Json.DeserializeObject(text);}
        private Dictionary<string,object> State(){return Repository.Obj(Parse(Key,Map()));}
        private void Save(Dictionary<string,object> state){repo.Call("settings.set",Map("key",Key,"value",repo.Json.Serialize(state)));}
        private void Binding(Dictionary<string,object> args,Dictionary<string,object> state){
            var provided=Repository.Obj(args.ContainsKey("binding")?args["binding"]:null);var actual=Repository.Obj(Parse("sync.binding",Map()));
            string url=Str(provided,"url"),user=Str(provided,"userId");
            if(url==""||user==""||url!=Str(actual,"url")||user!=Str(actual,"userId"))throw new InvalidOperationException("같은 Slate 동기화 계정으로 로그인해 주세요.");
            if(state.Count>0){var bound=Repository.Obj(state["binding"]);if(url!=Str(bound,"url")||user!=Str(bound,"userId"))throw new InvalidOperationException("이 캘린더 공유는 다른 계정에 연결되어 있습니다. 기존 계정으로 로그인해 주세요.");}
        }
        private List<Dictionary<string,object>> Current(Dictionary<string,object> state){
            var sources=ical.SharingSources();var ids=new HashSet<string>(StringComparer.Ordinal);var raw=Parse("google.calendarIds",null);
            if(raw!=null){var selected=raw as IList;if(selected==null)throw new InvalidOperationException("캘린더 표시 설정을 확인해 주세요.");foreach(object item in selected){var id=item as string;if(id==null)throw new InvalidOperationException("캘린더 표시 설정을 확인해 주세요.");ids.Add(id);}}
            else{string choice=Setting("google.calendarId") as string;if(!String.IsNullOrEmpty(choice))ids.Add(choice);else if(sources.Count>0)ids.Add(Str(sources[0],"id"));}
            var colors=Repository.Obj(Parse("google.calendarColors",Map()));var oauthIds=new HashSet<string>(ids.Where(id=>!id.StartsWith("ical-",StringComparison.Ordinal)),StringComparer.Ordinal);
            object baseline;if(state.TryGetValue("baseline",out baseline)){foreach(object rawItem in (IList)baseline){var item=Repository.Obj(rawItem);if(Str(item,"source")=="oauth")oauthIds.Add(Str(item,"id"));}}
            foreach(string id in oauthIds)sources.Add(Map("id",id,"source","oauth","name",id));
            foreach(var row in sources){string id=Str(row,"id");row["visible"]=ids.Contains(id);object color;row["color"]=Str(row,"source")=="ical"&&colors.TryGetValue(id,out color)?color:null;}
            return sources.OrderBy(row=>Str(row,"id"),StringComparer.Ordinal).ToList();
        }
        private string Fingerprint(List<Dictionary<string,object>> items){var canonical=items.OrderBy(row=>Str(row,"id"),StringComparer.Ordinal).Select(row=>Map("id",Str(row,"id"),"source",Str(row,"source"),"url",Str(row,"url"),"name",Str(row,"name"),"visible",row["visible"],"color",row["color"])).ToArray();using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(repo.Json.Serialize(canonical)))).Replace("-","").ToLowerInvariant();}
        private static bool Identifier(string text){return text.Length>0&&text.Length<=1024&&!text.Any(c=>Char.IsControl(c))&&text!="__proto__"&&text!="constructor"&&text!="prototype";}
        private static bool Number(object value){return value is int||value is long||value is double||value is decimal;}
        private List<Dictionary<string,object>> DocumentItems(Dictionary<string,object> doc){
            object version;if(!doc.TryGetValue("version",out version)||!Number(version)||Convert.ToDouble(version)!=1||!doc.ContainsKey("entries"))throw new InvalidOperationException("공유 캘린더 설정 형식이 올바르지 않습니다.");
            var entries=Repository.Obj(doc["entries"]);if(entries.Count>300)throw new InvalidOperationException("공유 캘린더 설정이 너무 큽니다.");var items=new List<Dictionary<string,object>>();
            var fields=new[]{"source","url","name","present","visible","color"};
            foreach(var entry in entries){
                if(!Identifier(entry.Key))throw new InvalidOperationException("공유 캘린더 식별자가 올바르지 않습니다.");var row=Repository.Obj(entry.Value);var values=Map();
                foreach(var field in row){
                    if(!fields.Contains(field.Key))throw new InvalidOperationException("공유 캘린더 변경 기록을 확인해 주세요.");var stamp=Repository.Obj(field.Value);object clock,value;double number;
                    if(!stamp.TryGetValue("clock",out clock)||!Number(clock)||!Double.TryParse(Convert.ToString(clock,System.Globalization.CultureInfo.InvariantCulture),out number)||number<1||number>9007199254740991||Math.Floor(number)!=number||!Regex.IsMatch(Str(stamp,"writer"),"^[a-f0-9]{32}$")||!stamp.TryGetValue("value",out value))throw new InvalidOperationException("공유 캘린더 변경 기록을 확인해 주세요.");
                    string text=value as string;bool valid=field.Key=="present"||field.Key=="visible"?value is bool:field.Key=="source"?text=="ical"||text=="oauth":field.Key=="url"?value==null||text!=null&&IcalCalendarService.ValidUrl(text):field.Key=="color"?value==null||text!=null&&Regex.IsMatch(text,"^#[a-f0-9]{6}$"):text!=null&&text.Length<=500&&!text.Contains("\0");
                    if(!valid)throw new InvalidOperationException("공유 캘린더 설정 값이 올바르지 않습니다.");values[field.Key]=value;
                }
                object present;if(!values.TryGetValue("present",out present)||!(present is bool)||!(bool)present)continue;
                if(!values.ContainsKey("source")||!values.ContainsKey("name")||!values.ContainsKey("visible")||!values.ContainsKey("color"))throw new InvalidOperationException("공유 캘린더 정보가 일부 없습니다.");
                string source=Str(values,"source"),url=Str(values,"url");if(source=="ical"&&(!IcalCalendarService.ValidUrl(url)||IcalCalendarService.Identity(url)!=entry.Key)||source=="oauth"&&entry.Key.StartsWith("ical-",StringComparison.Ordinal))throw new InvalidOperationException("공유 캘린더 연결 주소가 올바르지 않습니다.");
                var item=Map("id",entry.Key,"source",source,"name",values["name"],"visible",values["visible"],"color",values["color"]);if(source=="ical")item["url"]=url;items.Add(item);
            }
            return items.OrderBy(item=>Str(item,"id"),StringComparer.Ordinal).ToList();
        }
        internal object Handle(string method,Dictionary<string,object> args){
            var state=State();bool paired=state.Count>0,enabled=paired&&state.ContainsKey("enabled")&&(bool)state["enabled"];
            if(method=="google.sharing.status")return new {supported=true,enabled=enabled,paired=paired,lastSyncedAt=Str(state,"lastSyncedAt")};
            Binding(args,state);
            if(method=="google.sharing.enable"){
                string code=Str(args,"code");if(!Regex.IsMatch(code,"^SLATE1-[-_A-Za-z0-9]{42}[AEIMQUYcgkosw048]$"))throw new InvalidOperationException("캘린더 연결코드를 확인해 주세요.");
                if(paired&&Str(state,"code")!=code)throw new InvalidOperationException("기존 기기의 캘린더 연결코드를 사용해 주세요.");
                if(!paired)state=Map("binding",args["binding"],"code",code,"device",Guid.NewGuid().ToString("N"),"document",Map("version",1,"entries",Map()),"baseline",new object[0],"bootstrap",true);
                state["enabled"]=true;Save(state);return true;
            }
            if(method=="google.sharing.pause"){if(paired){state["enabled"]=false;Save(state);}return true;}
            if(method=="google.sharing.code"){if(!paired)throw new InvalidOperationException("먼저 캘린더 공유를 켜 주세요.");return Str(state,"code");}
            if(method=="google.sharing.read"){
                if(!enabled)return null;var current=Current(state);return new {device=Str(state,"device"),code=Str(state,"code"),document=state["document"],baseline=state["baseline"],current=current,fingerprint=Fingerprint(current),bootstrap=(bool)state["bootstrap"]};
            }
            if(method=="google.sharing.apply"){
                if(!enabled)throw new InvalidOperationException("캘린더 공유가 중지되어 있습니다.");var current=Current(state);if(Str(args,"fingerprint")!=Fingerprint(current))throw new InvalidOperationException("캘린더 설정이 변경되어 다음 동기화에서 다시 확인합니다.");
                var doc=Repository.Obj(args["document"]);if(repo.Json.Serialize(doc).Length>512000)throw new InvalidOperationException("공유 캘린더 설정이 너무 큽니다.");var items=DocumentItems(doc);var updates=new Dictionary<string,string>();bool changed=Fingerprint(current)!=Fingerprint(items);
                if(changed){ical.PrepareSharedSources(items,updates);
                var visible=items.Where(item=>(bool)item["visible"]).Select(item=>Str(item,"id")).ToList();var colors=Map();foreach(var item in items.Where(item=>Str(item,"source")=="ical"&&item["color"]!=null))colors[Str(item,"id")]=item["color"];
                updates["google.calendarIds"]=repo.Json.Serialize(visible);updates["google.calendarColors"]=repo.Json.Serialize(colors);
                string chosen=Setting("google.calendarId") as string;if(chosen!=null&&!items.Any(item=>Str(item,"id")==chosen))updates["google.calendarId"]=items.Count>0?Str(items[0],"id"):"";
                }
                state["document"]=doc;state["baseline"]=items;state["bootstrap"]=false;updates[Key]=repo.Json.Serialize(state);
                if(changed)ical.InvalidateSharingReads();repo.StoreSharedCalendarSettings(updates);return new {changed=changed};
            }
            if(method=="google.sharing.synced"){if(enabled){state["lastSyncedAt"]=Repository.Now();Save(state);}return true;}
            throw new InvalidOperationException("지원하지 않는 캘린더 공유 요청입니다.");
        }
    }
}
