using System;
using System.Collections.Generic;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;

namespace Slate {
    internal sealed partial class GoogleCalendarService {
        private static string Identity(Dictionary<string,object> args,string key) {string id=Str(args,key);if(id.Length==0||id.Length>1024||!System.Text.RegularExpressions.Regex.IsMatch(id,"^[A-Za-z0-9_-]+$"))throw new SafeError("Google 일정 ID를 확인하세요.");return id;}
        private async Task<string> Writer(string calendar,int generation) {string token=await AccessToken(generation);var entry=await Request(Api+"users/me/calendarList/"+Uri.EscapeDataString(calendar),"GET",null,token,generation);RequireSuccess(entry);string role=Str(entry.Data,"accessRole");if(role!="owner"&&role!="writer")throw new SafeError("이 캘린더는 읽기 전용입니다.");return token;}
        private async Task<object> Changes(Dictionary<string,object> args,int generation) {
            string calendar=CalendarId(args),url=Api+"calendars/"+Uri.EscapeDataString(calendar)+"/events?singleEvents=false&showDeleted=true&maxResults=2500&fields="+Uri.EscapeDataString("items(id,etag,status),nextPageToken,nextSyncToken");
            foreach(string key in new[]{"syncToken","pageToken"}){string value=Str(args,key);if(value.Length>8192||value.IndexOfAny(new[]{'\r','\n'})>=0)throw new SafeError("Google 동기화 토큰을 확인하세요.");if(value!="")url+="&"+key+"="+Uri.EscapeDataString(value);}
            var response=await Request(url,"GET",null,await AccessToken(generation),generation);if(response.Code==410&&Str(args,"syncToken")!="")return Map("reset",true);RequireSuccess(response);if(!response.Data.ContainsKey("items"))response.Data["items"]=new object[0];return response.Data;
        }
        private async Task<object> CreateEvent(Dictionary<string,object> args,int generation,bool task) {
            string calendar=CalendarId(args),identity=Identity(args,task?"taskId":"requestId"),title=Str(args,"title").Trim(),notes=Str(args,"notes");
            if(title.Length==0||title.Length>500||notes.Length>50000)throw new SafeError("일정 제목과 내용을 확인하세요.");
            Dictionary<string,object> start,end;
            if(!task&&(args.ContainsKey("startDate")||args.ContainsKey("endDate"))){DateTime a,b;if(!DateTime.TryParseExact(Str(args,"startDate"),"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out a)||!DateTime.TryParseExact(Str(args,"endDate"),"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out b)||(b-a).TotalDays!=1)throw new SafeError("종일 일정 날짜를 확인하세요.");start=Map("date",Str(args,"startDate"));end=Map("date",Str(args,"endDate"));}
            else {DateTimeOffset a,b;if(!DateTimeOffset.TryParse(Str(args,"start"),CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out a)||!DateTimeOffset.TryParse(Str(args,"end"),CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out b)||b<=a||(b-a).TotalHours>48)throw new SafeError("일정 시작·종료 시간을 확인하세요.");start=Map("dateTime",a.ToString("o"));end=Map("dateTime",b.ToString("o"));}
            string token=await Writer(calendar,generation),id=EventId(task?identity:"request:"+identity),path=Api+"calendars/"+Uri.EscapeDataString(calendar)+"/events",tag=task?"slateTaskId":"slateRequestId";
            var body=Map("id",id,"summary",title,"description",notes,"start",start,"end",end,"extendedProperties",Map("private",Map(tag,identity)));
            var response=await Request(path+"?sendUpdates=none","POST",repo.Json.Serialize(body),token,generation);
            if(response.Code==409){response=await Request(path+"/"+id,"GET",null,token,generation);RequireSuccess(response);if(Str(Obj(Value(Obj(Value(response.Data,"extendedProperties")),"private")),tag)!=identity||Str(response.Data,"status")=="cancelled")throw new SafeError("중복되거나 삭제된 일정입니다. 기존 일정은 변경하지 않았습니다.");}else RequireSuccess(response);return response.Data;
        }
        private async Task<object> DeleteEvent(Dictionary<string,object> args,int generation) {
            string calendar=CalendarId(args),id=Identity(args,"eventId"),etag=Str(args,"etag");if(etag.Length==0||etag.Length>1024||etag.IndexOfAny(new[]{'\r','\n'})>=0)throw new SafeError("최신 일정을 다시 불러온 뒤 삭제하세요.");
            string token=await Writer(calendar,generation),path=Api+"calendars/"+Uri.EscapeDataString(calendar)+"/events/"+Uri.EscapeDataString(id);
            var original=await Request(path,"GET",null,token,generation);RequireSuccess(original);if(original.Data.ContainsKey("recurrence")||original.Data.ContainsKey("recurringEventId"))throw new SafeError("반복 일정은 Google Calendar에서 변경해 주세요.");
            if(Str(original.Data,"etag")!=etag)throw new SafeError("다른 곳에서 이 일정이 변경되었습니다. 새로고침 후 다시 삭제해 주세요.");
            var response=await Request(path+"?sendUpdates=none","DELETE",null,token,generation,etag);RequireSuccess(response);return Map("deleted",true);
        }
    }
}
