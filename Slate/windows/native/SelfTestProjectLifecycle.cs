using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Slate {
    internal static partial class SelfTest {
        private static void ProjectLifecycleTests(string outputDirectory) {
            string folder=Path.Combine(outputDirectory,"project-lifecycle"),key=null;
            using(var r=new Repository(folder)) {
                var project=Category("legacy-project","Synthetic archived project");var task=TaskRow("legacy-task","legacy-project",null);key=(string)project["sortKey"];
                Command(r,"legacy-create","할 일 만들기",true,Change("categories",project),Change("tasks",task));
                var archived=Rows(r,"categories").First(row=>(string)row["id"]=="legacy-project");archived["sortKey"]="~project-legacy-v1:2026-10-23T00:00:00.000Z|"+key;
                var inbox=Rows(r,"categories").First(row=>(string)row["id"]=="inbox");inbox["sortKey"]="~project-legacy-v1:2026-10-23T00:00:00.000Z|"+(string)inbox["sortKey"];
                string before=r.Json.Serialize(r.Call("snapshot",D()));int pending=Pending(r).Count;
                Reject(delegate{Command(r,"legacy-protected","프로젝트 레거시 전환",true,Change("categories",inbox));},"Inbox cannot be archived");
                Assert(before==r.Json.Serialize(r.Call("snapshot",D()))&&Pending(r).Count==pending,"blocked protected archive rolls back project and outbox atomically");
                string taskBefore=r.Json.Serialize(TaskById(r,"legacy-task"));Command(r,"legacy-archive","프로젝트 레거시 전환",true,Change("categories",archived));
                Assert(Pending(r).Count==pending+1&&r.Json.Serialize(TaskById(r,"legacy-task"))==taskBefore&&TaskById(r,"legacy-task")["completedAt"]==null,"unfinished archive syncs only its project row and preserves incomplete task content");
                var page=Normalize(r,r.Call("activity.page",D()));var record=ActivityRows(r,page).First(row=>(string)row["label"]=="프로젝트 레거시 전환");var effect=Repository.Obj(((IList)record["changes"])[0]);
                Assert((bool)Repository.Obj(effect["after"])["projectLegacy"]&&!(bool)Repository.Obj(effect["before"])["projectLegacy"],"activity projects explicit legacy state without exposing order metadata");
                pending=Pending(r).Count;var edit=TaskById(r,"legacy-task");edit["notes"]="Forbidden edit";
                Reject(delegate{Command(r,"legacy-edit","내용 변경",true,Change("tasks",edit));},"legacy task editing requires restoration");
                Reject(delegate{Command(r,"legacy-new-task","할 일 만들기",true,Change("tasks",TaskRow("legacy-new","legacy-project",null)));},"legacy project cannot receive a new task");
                Assert(Pending(r).Count==pending&&r.Json.Serialize(TaskById(r,"legacy-task"))==taskBefore,"rejected legacy writes leave content and pending sync unchanged");
                r.Call("operations.undo",D("clientCommandId","legacy-undo"));Assert((string)Rows(r,"categories").First(row=>(string)row["id"]=="legacy-project")["sortKey"]==key,"undo unfinished archive restores exact project order");
                r.Call("operations.redo",D("clientCommandId","legacy-redo"));Assert(((string)Rows(r,"categories").First(row=>(string)row["id"]=="legacy-project")["sortKey"]).StartsWith("~project-legacy-v1:"),"redo reapplies unfinished legacy without altering task content");
            }
            using(var r=new Repository(folder)) {
                var archived=Rows(r,"categories").First(row=>(string)row["id"]=="legacy-project");Assert(((string)archived["sortKey"]).StartsWith("~project-legacy-v1:"),"legacy state survives native restart");
                archived["sortKey"]=key;Command(r,"legacy-restore","프로젝트 복원",true,Change("categories",archived));var task=TaskById(r,"legacy-task");task["notes"]="Restored editable memo";Command(r,"legacy-restored-edit","내용 변경",true,Change("tasks",task));Assert((string)TaskById(r,"legacy-task")["notes"]=="Restored editable memo","restoring retains original identities and permits normal edits");
                var colored=Rows(r,"categories").First(row=>(string)row["id"]=="legacy-project");colored["sortKey"]="~project-color-v1:teal|"+key;Command(r,"project-color","프로젝트 색상 변경",true,Change("categories",colored));
                var colorPage=Normalize(r,r.Call("activity.page",D()));var colorRecord=ActivityRows(r,colorPage).First(row=>(string)row["label"]=="프로젝트 색상 변경");var colorEffect=Repository.Obj(((IList)colorRecord["changes"])[0]);Assert((string)Repository.Obj(colorEffect["after"])["projectColor"]=="teal","project color is retained by native activity projection");
                r.Call("operations.undo",D("clientCommandId","color-undo"));Assert((string)Rows(r,"categories").First(row=>(string)row["id"]=="legacy-project")["sortKey"]==key,"undo color restores exact previous project state");
                r.Call("operations.redo",D("clientCommandId","color-redo"));colored=Rows(r,"categories").First(row=>(string)row["id"]=="legacy-project");colored["sortKey"]="~project-legacy-v1:2026-10-23T00:00:00.000Z|"+(string)colored["sortKey"];Command(r,"color-legacy","프로젝트 레거시 전환",true,Change("categories",colored));
                colorPage=Normalize(r,r.Call("activity.page",D()));colorRecord=ActivityRows(r,colorPage).First(row=>(string)row["label"]=="프로젝트 레거시 전환");colorEffect=Repository.Obj(((IList)colorRecord["changes"])[0]);Assert((bool)Repository.Obj(colorEffect["after"])["projectLegacy"]&&(string)Repository.Obj(colorEffect["after"])["projectColor"]=="teal","legacy and project color metadata compose without a schema migration");
                string originalColorKey=(string)colored["sortKey"];int autoPending=Pending(r).Count;string originalTask=r.Json.Serialize(TaskById(r,"legacy-task"));colored["sortKey"]="~project-legacy-v1:2026-10-23T00:00:00.000Z|~project-auto-color-v1:blue|"+key;Command(r,"auto-color","프로젝트 색상 변경",true,Change("categories",colored));
                colorPage=Normalize(r,r.Call("activity.page",D()));colorRecord=ActivityRows(r,colorPage).First(row=>(string)row["label"]=="프로젝트 색상 변경");colorEffect=Repository.Obj(((IList)colorRecord["changes"])[0]);var automatic=Repository.Obj(colorEffect["after"]);Assert((string)automatic["projectColor"]=="blue"&&(string)automatic["projectColorMode"]=="auto"&&(bool)automatic["projectLegacy"],"automatic family color and mode are projected inside legacy metadata");
                Assert(Pending(r).Count==autoPending+1&&r.Json.Serialize(TaskById(r,"legacy-task"))==originalTask,"automatic color syncs only the project row and leaves task content unchanged");
                r.Call("operations.undo",D("clientCommandId","auto-color-undo"));Assert((string)Rows(r,"categories").First(row=>(string)row["id"]=="legacy-project")["sortKey"]==originalColorKey,"undo automatic color returns the exact manual color and original order");
            }
        }
    }
}
