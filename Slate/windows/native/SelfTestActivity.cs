using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Slate {
    internal static partial class SelfTest {
        private static List<Dictionary<string,object>> ActivityRows(Repository r,Dictionary<string,object> page) {return ((IList)page["rows"]).Cast<object>().Select(Repository.Obj).ToList();}
        private static void ActivityTests(string outputDirectory) {
            string folder=Path.Combine(outputDirectory,"activity");
            using(var r=new Repository(folder)) {
                var area=Category("activity-area","Original area");var destination=Category("activity-destination","Destination");var task=TaskRow("activity-task","activity-area",null);
                var args=D("clientCommandId","activity-create","recordHistory",true,"historyLabel","할 일 만들기","changes",new[]{Change("categories",area),Change("categories",destination),Change("tasks",task)});
                r.Call("mutation",args);r.Call("mutation",args);
                var done=TaskById(r,"activity-task");done["completedAt"]=Repository.Now();Command(r,"activity-done","할 일 완료",true,Change("tasks",done));
                r.Call("operations.undo",D("clientCommandId","activity-undo"));r.Call("operations.redo",D("clientCommandId","activity-redo"));
                var renamed=Rows(r,"categories").First(x=>(string)x["id"]=="activity-area");renamed["name"]="New area name";Command(r,"activity-rename","이름 변경",true,Change("categories",renamed));
                var page=Normalize(r,r.Call("activity.page",D()));var records=ActivityRows(r,page);
                Assert(records.Count==5 && records.Count(x=>(string)x["kind"]=="undo")==1 && records.Count(x=>(string)x["kind"]=="redo")==1,"activity includes nonduplicated commands plus immutable undo and redo actions");
                var completion=records.First(x=>(string)x["kind"]=="change"&&(string)x["label"]=="할 일 완료");var effect=Repository.Obj(((IList)completion["changes"])[0]);var context=Repository.Obj(effect["context"]);
                Assert((string)Repository.Obj(context["after"])["areaName"]=="Original area" && (bool)effect["exactNames"],"activity retains area names captured before later renaming");
                Assert(!r.Json.Serialize(page).Contains("Methods 정리") && !Repository.Obj(effect["after"]).ContainsKey("notes"),"activity projection omits memo bodies while retaining task identity and state");
                for(int i=0;i<55;i++){var edit=TaskById(r,"activity-task");edit["title"]="Synthetic edit "+i;Command(r,"activity-edit-"+i,"제목 변경",false,Change("tasks",edit));}
                var first=Normalize(r,r.Call("activity.page",D()));var extra=TaskById(r,"activity-task");extra["title"]="After snapshot";Command(r,"activity-extra","제목 변경",false,Change("tasks",extra));
                var second=Normalize(r,r.Call("activity.page",D("anchor",first["anchor"],"before",first["nextBefore"])));
                Assert(ActivityRows(r,first).Count==50 && ActivityRows(r,second).Count==10 && second["nextBefore"]==null && ActivityRows(r,first).Concat(ActivityRows(r,second)).Select(x=>x["position"]).Distinct().Count()==60,"activity pagination reads beyond fifty events with a stable anchor despite new writes");
                string before=r.Json.Serialize(r.Call("snapshot",D()));int pending=Pending(r).Count;
                string text="활동 기록\r\n1. Original area / Synthetic edit — 완료";
                string file=(string)Normalize(r,r.Call("activity.export",D("text",text)))["path"],other=(string)Normalize(r,r.Call("activity.export",D("text",text)))["path"];
                Assert(file!=other && File.ReadAllText(file)==text && file.StartsWith(Path.Combine(folder,"exports")),"activity exports exact Unicode plain text to unique local files without replacing older exports");
                Assert(Pending(r).Count==pending && r.Json.Serialize(r.Call("snapshot",D()))==before,"reading and exporting activity never changes tasks, history state or sync outbox");
                Reject(delegate{r.Call("activity.page",D("before",-1));},"activity rejects invalid cursors");
            }
            using(var r=new Repository(folder))Assert(ActivityRows(r,Normalize(r,r.Call("activity.page",D()))).Count==50,"activity journal remains readable after restart");
        }
    }
}
