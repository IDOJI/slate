using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Slate {
    internal static partial class SelfTest {
        private const string PM="\n\n<!-- slate-priority:v1 -->\n",TM="\n\n<!-- slate-tags:v1 -->\n",SM="\n\n<!-- slate-subtasks:v1 -->\n";
        private static Dictionary<string,object> Flags(object important,object urgent) {return D("important",important,"urgent",urgent);}
        private static Dictionary<string,object> ReadPriority(Repository r,string notes) {
            int at=notes.LastIndexOf(PM,StringComparison.Ordinal)+PM.Length,end=notes.Length;
            foreach(string marker in new[]{TM,SM}) {int next=notes.IndexOf(marker,at,StringComparison.Ordinal);if(next>=0 && next<end)end=next;}
            return Repository.Obj(r.Json.DeserializeObject(notes.Substring(at,end-at)));
        }
        private static void PriorityUndoTests(string outputDirectory) {
            using(var r=new Repository(Path.Combine(outputDirectory,"priority-field-inverse"))) {
                var task=TaskRow("priority-task","inbox",null);
                task["notes"]="Original memo"+TM+"[\"Research\",\"급X중O\"]"+SM+"[{\"id\":\"child\",\"title\":\"Keep child\",\"completed\":false}]";
                Mutate(r,Change("tasks",task));var before=TaskById(r,"priority-task");var after=new Dictionary<string,object>(before);
                after["notes"]="Original memo"+PM+"{\"important\":false,\"urgent\":false}"+TM+"[\"Research\"]"+SM+"[{\"id\":\"child\",\"title\":\"Keep child\",\"completed\":false}]";
                Command(r,"classify-one","우선순위 변경",true,Baseline("tasks",before,after));
                var classified=TaskById(r,"priority-task");var edited=new Dictionary<string,object>(classified);
                string suffix=TM+"[  \"Research\", \"Added\"  ]"+SM+"[ { \"id\":\"child\", \"title\":\"New child title\", \"completed\":true }, {\"id\":\"new-child\",\"title\":\"Added later\",\"completed\":false} ]";
                edited["notes"]="New memo bytes\r\nPreserve spacing  "+PM+"{\"important\":false,\"urgent\":false}"+suffix;
                Command(r,"unrelated-priority-notes","메모",false,Baseline("tasks",classified,edited));
                int operations;
                using(var raw=new Sqlite(r.DatabasePath)) operations=raw.Query("SELECT * FROM local_operations").Count;
                var undoArgs=D("taskId","priority-task","before",Flags(true,false),"after",Flags(false,false),"clientCommandId","quick-priority-undo");
                string response=r.Json.Serialize(r.Call("operations.undoPriority",undoArgs));var undone=TaskById(r,"priority-task");var flags=ReadPriority(r,(string)undone["notes"]);
                Assert((bool)flags["important"] && !(bool)flags["urgent"] && ((string)undone["notes"]).StartsWith("New memo bytes\r\nPreserve spacing  ") && ((string)undone["notes"]).EndsWith(suffix),"priority-specific undo restores flags from legacy tags while preserving every current memo, tag and checklist byte");
                int pending=Pending(r).Count;Assert(r.Json.Serialize(r.Call("operations.undoPriority",undoArgs))==response && Pending(r).Count==pending,"priority inverse retries the original command receipt without a second inverse revision");
                using(var raw=new Sqlite(r.DatabasePath)) Assert(raw.Query("SELECT * FROM local_operations").Count==operations && raw.Query("SELECT * FROM local_operation_actions").Count==1,"quick priority inverse consumes its original journal operation instead of recording an ordinary mutation");
                var op=LatestOperation(r);Assert((string)op["state"]=="undone" && (bool)op["canRedo"],"priority inverse marks original operation undone and available for redo");
                r.Call("operations.redo",D("id",op["id"],"clientCommandId","priority-redo"));var redone=TaskById(r,"priority-task");flags=ReadPriority(r,(string)redone["notes"]);
                Assert(!(bool)flags["important"] && !(bool)flags["urgent"] && ((string)redone["notes"]).EndsWith(suffix) && ((string)redone["notes"]).StartsWith("New memo bytes\r\nPreserve spacing  "),"global redo changes only priority flags and keeps later note, tag and child edits");
                var conflicting=new Dictionary<string,object>(redone);conflicting["notes"]="Different memo"+PM+"{\"important\":false,\"urgent\":true}"+suffix;
                Command(r,"conflicting-priority","동시 변경",false,Baseline("tasks",redone,conflicting));pending=Pending(r).Count;
                Reject(delegate{r.Call("operations.undo",D("id",op["id"]));},"global priority undo refuses later changes to either priority flag");
                Assert((string)TaskById(r,"priority-task")["notes"]==(string)conflicting["notes"] && Pending(r).Count==pending,"priority conflict rolls back inverse effects and keeps the current notes unchanged");
            }
            using(var r=new Repository(Path.Combine(outputDirectory,"priority-null-inverse"))) {
                var task=TaskRow("priority-null","inbox",null);task["notes"]="Unclassified memo";Mutate(r,Change("tasks",task));var before=TaskById(r,"priority-null");var first=new Dictionary<string,object>(before);first["notes"]="Unclassified memo"+PM+"{\"important\":true,\"urgent\":true}";
                Command(r,"priority-a","우선순위 변경",true,Baseline("tasks",before,first));var applied=TaskById(r,"priority-null");var second=new Dictionary<string,object>(applied);second["notes"]="Unclassified memo"+PM+"{\"important\":false,\"urgent\":false}";
                Command(r,"priority-b","우선순위 변경",true,Baseline("tasks",applied,second));
                Reject(delegate{r.Call("operations.undoPriority",D("taskId","priority-null","before",Flags(null,null),"after",Flags(true,true)));},"quick undo rejects a superseded transition instead of searching an older matching operation");
                r.Call("operations.undoPriority",D("taskId","priority-null","before",Flags(true,true),"after",Flags(false,false),"clientCommandId","undo-priority-b"));
                var newer=TaskById(r,"priority-null");var note=new Dictionary<string,object>(newer);note["notes"]="Memo added later"+PM+"{\"important\":true,\"urgent\":true}"+TM+"[\"급O중X\",\"Keep\"]";
                Command(r,"memo-with-legacy-tag","메모",false,Baseline("tasks",newer,note));
                r.Call("operations.undo",D("clientCommandId","undo-priority-a"));var undone=TaskById(r,"priority-null");var flags=ReadPriority(r,(string)undone["notes"]);
                Assert(flags["important"]==null && flags["urgent"]==null && ((string)undone["notes"]).StartsWith("Memo added later") && ((string)undone["notes"]).EndsWith(TM+"[\"급O중X\",\"Keep\"]"),"unclassified priority restoration uses explicit null flags without reinterpreting or destroying later legacy tags");
                r.Call("operations.redo",D("clientCommandId","redo-priority-a"));r.Call("operations.redo",D("clientCommandId","redo-priority-b"));flags=ReadPriority(r,(string)TaskById(r,"priority-null")["notes"]);
                Assert(!(bool)flags["important"] && !(bool)flags["urgent"] && ((string)TaskById(r,"priority-null")["notes"]).StartsWith("Memo added later"),"multilevel priority undo and redo preserves unrelated later memo changes");
                Reject(delegate{r.Call("operations.undoPriority",D("taskId","priority-null","before",Flags(0,false),"after",Flags(false,false)));},"priority-specific inverse validates nullable boolean flags at the native boundary");
            }
        }
    }
}
