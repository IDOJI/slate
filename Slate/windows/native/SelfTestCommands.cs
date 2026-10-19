using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Slate {
    internal static partial class SelfTest {
        private static Dictionary<string,object> Command(Repository r,string id,string label,bool history,params Dictionary<string,object>[] changes) {
            var args=D("clientCommandId",id,"historyLabel",label,"recordHistory",history,"changes",changes);
            r.Call("mutation",args); return args;
        }
        private static Dictionary<string,object> Baseline(string entity,Dictionary<string,object> before,Dictionary<string,object> after) {return D("entity",entity,"before",before,"value",after);}
        private static Dictionary<string,object> TaskById(Repository r,string id) {return Rows(r,"tasks").First(delegate(Dictionary<string,object> row){return (string)row["id"]==id;});}
        private static Dictionary<string,object> LatestOperation(Repository r) {return ((IList)Normalize(r,r.Call("operations.list",D()))["operations"]).Cast<object>().Select(Repository.Obj).First();}
        private static void CommandTests(string outputDirectory) {
            string folder=Path.Combine(outputDirectory,"local-commands"); string originalResponse;
            using(var r=new Repository(folder)) {
                var task=TaskRow("command-task","inbox",null);
                var createArgs=D("clientCommandId","create-once","changes",new[]{Baseline("tasks",null,task)});
                originalResponse=r.Json.Serialize(r.Call("mutation",createArgs)); int pending=Pending(r).Count;
                task["title"]="payload changed";
                Reject(delegate{r.Call("mutation",createArgs);},"command ID reuse with a different payload is rejected"); task["title"]="논문 읽기 — 한글 테스트";
                Assert(r.Json.Serialize(r.Call("mutation",createArgs))==originalResponse && Pending(r).Count==pending,"lost-response retry returns original receipt without duplicating outbox");
                var before=TaskById(r,"command-task"); var first=new Dictionary<string,object>(before); first["title"]="first edit";
                Command(r,"edit-one","제목 변경",true,Baseline("tasks",before,first));
                var second=new Dictionary<string,object>(before); second["notes"]="independent note";
                Command(r,"notes-one","메모",false,Baseline("tasks",before,second));
                var saved=TaskById(r,"command-task");
                Assert((string)saved["title"]=="first edit" && (string)saved["notes"]=="independent note","field baselines preserve unrelated intervening edits while applying the requested field");
                var stale=new Dictionary<string,object>(before); stale["title"]="stale title"; int count=Pending(r).Count;
                Reject(delegate{Command(r,"stale-command","오래된 변경",true,Baseline("categories",null,Category("stale-category","would rollback")),Baseline("tasks",before,stale));},"stale touched field rejects whole command");
                Assert(!Rows(r,"categories").Any(delegate(Dictionary<string,object> row){return (string)row["id"]=="stale-category";}) && Pending(r).Count==count,"stale command rolls back rows, history and outbox together");
                r.Call("operations.undo",D("clientCommandId","undo-one")); saved=TaskById(r,"command-task");
                Assert((string)saved["title"]==(string)before["title"] && (string)saved["notes"]=="independent note" && String.CompareOrdinal((string)saved["updatedAt"],(string)before["updatedAt"])>0,"undo only reverts touched fields and advances modification timestamp");
                r.Call("operations.redo",D("clientCommandId","redo-one"));
                var afterRedo=TaskById(r,"command-task"); var two=new Dictionary<string,object>(afterRedo); two["title"]="second edit";
                Command(r,"edit-two","두 번째 제목",true,Baseline("tasks",afterRedo,two));
                r.Call("operations.undo",D("clientCommandId","undo-two")); r.Call("operations.undo",D("clientCommandId","undo-three"));
                Assert((string)TaskById(r,"command-task")["title"]==(string)before["title"],"multilevel undo tolerates its own newer timestamps");
                r.Call("operations.redo",D("clientCommandId","redo-two")); r.Call("operations.redo",D("clientCommandId","redo-three"));
                Assert((string)TaskById(r,"command-task")["title"]=="second edit" && (string)TaskById(r,"command-task")["notes"]=="independent note","multilevel redo restores command order and preserves unrelated fields");
                var conflictingBefore=TaskById(r,"command-task"); var conflictingAfter=new Dictionary<string,object>(conflictingBefore); conflictingAfter["title"]="other editor";
                Command(r,"other-editor","자동 저장",false,Baseline("tasks",conflictingBefore,conflictingAfter)); count=Pending(r).Count;
                Reject(delegate{r.Call("operations.undo",D("clientCommandId","blocked-undo"));},"undo refuses an intervening edit of a touched field");
                Assert((string)TaskById(r,"command-task")["title"]=="other editor" && Pending(r).Count==count,"blocked undo creates no inverse writes");
                Assert((string)LatestOperation(r)["state"]=="applied" && !(bool)LatestOperation(r)["canUndo"],"history exposes blocked recovery without revealing task data in labels");
                var atomicNew=Category("atomic-category","Atomic"); var invalid=TaskRow("invalid-command-task","missing-parent",null);
                Reject(delegate{Command(r,"failed-transaction","실패",true,Baseline("categories",null,atomicNew),Baseline("tasks",null,invalid));},"invalid FK aborts journaled transaction");
                using(var raw=new Sqlite(r.DatabasePath)) {
                    Assert(raw.Query("SELECT command_id FROM local_command_receipts WHERE command_id='failed-transaction'").Count==0 && raw.Query("SELECT command_id FROM local_operations WHERE command_id='failed-transaction'").Count==0 && !Rows(r,"categories").Any(delegate(Dictionary<string,object> row){return (string)row["id"]=="atomic-category";}),"failed transaction stores no success receipt or operation record");
                    Assert(raw.Query("SELECT * FROM local_operation_actions").Count==6,"inverse actions retain durable before/after records");
                }
                Assert(r.Json.Serialize(r.Call("mutation",createArgs))==originalResponse,"old successful retry returns its exact original result after later edits");
                string snapshotBefore=r.Json.Serialize(r.Call("snapshot",D())),historyBefore=r.Json.Serialize(r.Call("operations.list",D()));
                string backup=(string)Normalize(r,r.Call("backup",D()))["path"];
                string restoredFolder=Path.Combine(outputDirectory,"command-restore"); Directory.CreateDirectory(restoredFolder); File.Copy(backup,Path.Combine(restoredFolder,"slate.db"));
                using(var restored=new Repository(restoredFolder)) {
                    Assert(restored.Json.Serialize(restored.Call("snapshot",D()))==snapshotBefore && restored.Json.Serialize(restored.Call("operations.list",D()))==historyBefore,"actual SQLite backup restore preserves tasks, notes, parent rows and operation states exactly");
                    using(var restoredRaw=new Sqlite(restored.DatabasePath)) using(var liveRaw=new Sqlite(r.DatabasePath)) {
                        Assert(new[]{"local_operations","local_operation_actions","local_command_receipts","sync_outbox"}.All(delegate(string table){return Convert.ToInt64(restoredRaw.Query("SELECT count(*) AS n FROM "+table)[0]["n"])==Convert.ToInt64(liveRaw.Query("SELECT count(*) AS n FROM "+table)[0]["n"]);}),"restored backup retains every command receipt, inverse action, history and queued revision");
                    }
                    Assert(restored.Json.Serialize(restored.Call("mutation",createArgs))==originalResponse,"restored receipt replays the exact original command result");
                }
            }
            using(var reopened=new Repository(folder)) {
                var task=TaskRow("command-task","inbox",null);
                // Creation timestamps are payload: reproduce the first request from its persisted operation.
                using(var raw=new Sqlite(reopened.DatabasePath)) {
                    var operation=raw.Query("SELECT effects FROM local_operations WHERE command_id='create-once'")[0];
                    var effect=Repository.Obj(((IList)reopened.Json.DeserializeObject((string)operation["effects"]))[0]); var after=Repository.Obj(effect["after"]);
                    Assert(raw.Query("SELECT * FROM local_command_receipts").Count>5 && (string)after["id"]=="command-task","local command receipts and field history survive restart");
                }
                Assert((string)TaskById(reopened,"command-task")["title"]=="other editor" && ((IList)Normalize(reopened,reopened.Call("operations.list",D()))["operations"]).Count==2,"task state and semantic operation list survive restart");
            }
            CommandNameTests(outputDirectory); CommandMoveTests(outputDirectory); CommandCreationTests(outputDirectory); LocalJournalBackupTests(outputDirectory); PriorityUndoTests(outputDirectory);
        }
        private static void LocalJournalBackupTests(string outputDirectory) {
            string folder=Path.Combine(outputDirectory,"before-local-journal"); Directory.CreateDirectory(folder); string path=Path.Combine(folder,"slate.db"),at=Repository.Now();
            using(var raw=new Sqlite(path)) {
                raw.Execute("CREATE TABLE categories(id TEXT PRIMARY KEY,name TEXT NOT NULL,sort_key TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,deleted_at TEXT)");
                raw.Execute("CREATE TABLE sections(id TEXT PRIMARY KEY,category_id TEXT NOT NULL REFERENCES categories(id),name TEXT NOT NULL,sort_key TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,deleted_at TEXT)");
                raw.Execute("CREATE TABLE tasks(id TEXT PRIMARY KEY,category_id TEXT NOT NULL REFERENCES categories(id),section_id TEXT REFERENCES sections(id),title TEXT NOT NULL,notes TEXT NOT NULL,sort_key TEXT NOT NULL,scheduled_date TEXT,deadline_date TEXT,dday_enabled INTEGER NOT NULL DEFAULT 0,completed_at TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,deleted_at TEXT,scheduled_start_minute INTEGER,scheduled_end_minute INTEGER)");
                raw.Execute("CREATE TABLE sync_outbox(id INTEGER PRIMARY KEY AUTOINCREMENT,entity TEXT NOT NULL,entity_id TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,acknowledged_at TEXT)");
                raw.Execute("CREATE TABLE sync_state(key TEXT PRIMARY KEY,protected_value TEXT)");
                raw.Execute("INSERT INTO categories VALUES('inbox','Existing inbox','a0',?,?,NULL)",at,at);
                raw.Execute("INSERT INTO tasks VALUES('backup-task','inbox',NULL,'Retained task','Retained notes','a1','2026-10-19',NULL,0,NULL,?,?,NULL,NULL,NULL)",at,at);
                raw.Execute("PRAGMA user_version=3");
            }
            using(var upgraded=new Repository(folder)) Assert(Rows(upgraded,"tasks").Count==1 && (string)Rows(upgraded,"tasks")[0]["notes"]=="Retained notes","first journal initialization retains existing v3 task data");
            string[] backups=Directory.GetFiles(Path.Combine(folder,"backups"),"slate-before-local-commands-*.db");
            Assert(backups.Length==1,"first local journal use creates one uniquely named consistent backup for existing v3 databases");
            using(var original=new Sqlite(backups[0])) Assert(original.Query("SELECT name FROM sqlite_master WHERE name='local_operations'").Count==0 && (string)original.Query("SELECT title FROM tasks WHERE id='backup-task'")[0]["title"]=="Retained task" && Convert.ToInt64(original.Query("PRAGMA user_version")[0]["user_version"])==3,"pre-journal backup retains original tables, task values and version before additive schema work");
            using(var reopened=new Repository(folder)) Assert(Rows(reopened,"tasks").Count==1,"journal initialization is safe to reopen");
            Assert(Directory.GetFiles(Path.Combine(folder,"backups"),"slate-before-local-commands-*.db").Length==1,"reopening an existing local journal does not repeat first-use backup");
        }
        private static void CommandNameTests(string outputDirectory) {
            using(var r=new Repository(Path.Combine(outputDirectory,"command-names"))) {
                Command(r,"name-one","영역 생성",false,Baseline("categories",null,Category("name-a","  ＳＴＲＡＳＳＥ  ")));
                Assert((string)Rows(r,"categories").First(delegate(Dictionary<string,object> row){return (string)row["id"]=="name-a";})["name"]=="ＳＴＲＡＳＳＥ","new names trim display whitespace");
                Reject(delegate{Command(r,"name-two","중복",false,Baseline("categories",null,Category("name-b","Straße")));},"NFKC plus full case fold detects expanded Unicode name conflicts");
                Mutate(r,Change("categories",Category("another-parent","Other parent")),Change("sections",Section("section-name-a","name-a")));
                Mutate(r,Change("sections",Section("section-name-b","another-parent")));
                var sameParent=Section("section-name-c","name-a");
                Reject(delegate{Mutate(r,Change("sections",sameParent));},"same-parent names conflict while another parent can use the same section name");
                string eighty=String.Concat(Enumerable.Repeat(Char.ConvertFromUtf32(0x1F680),80).ToArray());
                Mutate(r,Change("categories",Category("unicode-80",eighty)));
                Reject(delegate{Mutate(r,Change("categories",Category("unicode-81",eighty+"a")));},"name length counts Unicode scalar values instead of UTF16 code units");
                var category=Rows(r,"categories").First(delegate(Dictionary<string,object> row){return (string)row["id"]=="unicode-80";}); category["deletedAt"]=Repository.Now(); Mutate(r,Change("categories",category));
                Reject(delegate{Mutate(r,Change("categories",Category("reserved-name",eighty)));},"tombstone names stay reserved until explicit restoration resolution");
                var imported=Category("legacy-a","Legacy duplicate"); var imported2=Category("legacy-b","Legacy duplicate");
                r.Call("sync.merge",D("changes",new[]{Change("categories",imported),Change("categories",imported2)}));
                imported["sortKey"]="new-order"; Mutate(r,Change("categories",imported));
                Assert(Rows(r,"categories").Count(delegate(Dictionary<string,object> row){return (string)row["name"]=="Legacy duplicate";})==2,"sync imports and unchanged legacy duplicates survive unrelated local edits");
                var composed=Category("accent-one","é"); Mutate(r,Change("categories",composed));
                Reject(delegate{Mutate(r,Change("categories",Category("accent-two","e\u0301")));},"canonically equivalent names conflict");
                Assert(NormalizedNameForTest("Σςσ")==NormalizedNameForTest("σσσ") && NormalizedNameForTest("İ")==NormalizedNameForTest("i\u0307") && NormalizedNameForTest("\U00010400")==NormalizedNameForTest("\U00010428"),"frozen casefold handles Greek final sigma, Turkish dotted I and supplementary characters");
            }
        }
        private static string NormalizedNameForTest(string value) {return UnicodeNames.Fold(value.Normalize(System.Text.NormalizationForm.FormKC));}
        private static void CommandMoveTests(string outputDirectory) {
            using(var r=new Repository(Path.Combine(outputDirectory,"command-moves"))) {
                var category=Category("move-category","Move target"); var section=Section("moving-section","inbox"); var task=TaskRow("moving-task","inbox","moving-section");
                Mutate(r,Change("categories",category),Change("sections",section),Change("tasks",task));
                var sectionBefore=Rows(r,"sections")[0]; var sectionAfter=new Dictionary<string,object>(sectionBefore); sectionAfter["categoryId"]="move-category";
                Reject(delegate{Command(r,"bad-move","목록 이동",true,Baseline("sections",sectionBefore,sectionAfter));},"section move without moving children rolls back");
                var taskBefore=TaskById(r,"moving-task"); var taskAfter=new Dictionary<string,object>(taskBefore); taskAfter["categoryId"]="move-category";
                Command(r,"good-move","목록 이동",true,Baseline("sections",sectionBefore,sectionAfter),Baseline("tasks",taskBefore,taskAfter));
                Assert((string)TaskById(r,"moving-task")["categoryId"]=="move-category" && (string)TaskById(r,"moving-task")["notes"]==(string)taskBefore["notes"],"atomic section and child move preserves unrelated task values");
                r.Call("operations.undo",D()); Assert((string)Rows(r,"sections")[0]["categoryId"]=="inbox" && (string)TaskById(r,"moving-task")["categoryId"]=="inbox","move undo restores both parent and child relationships atomically");
            }
        }
        private static void CommandCreationTests(string outputDirectory) {
            using(var r=new Repository(Path.Combine(outputDirectory,"command-creations"))) {
                var task=TaskRow("new-task","inbox",null); Command(r,"create-undo","할 일 생성",true,Baseline("tasks",null,task));
                r.Call("operations.undo",D("clientCommandId","new-undo")); Assert(TaskById(r,"new-task")["deletedAt"]!=null && Rows(r,"tasks").Count==1,"creation undo uses a retained tombstone, never physical deletion");
                string response=r.Json.Serialize(r.Call("operations.redo",D("clientCommandId","new-redo"))); int pending=Pending(r).Count;
                Assert(TaskById(r,"new-task")["deletedAt"]==null && r.Json.Serialize(r.Call("operations.redo",D("clientCommandId","new-redo")))==response && Pending(r).Count==pending,"creation redo restores the same ID and idempotently replays a lost response");
                r.Call("operations.undo",D()); var fresh=TaskRow("new-branch","inbox",null); Command(r,"new-branch-command","새 할 일",true,Baseline("tasks",null,fresh));
                Reject(delegate{r.Call("operations.redo",D());},"a new semantic action invalidates redo without erasing its stored history");
            }
        }
    }
}
