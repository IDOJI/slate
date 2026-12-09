using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

namespace Slate {
    internal static partial class SelfTest {
        private static readonly List<string> Passed=new List<string>();
        private static Dictionary<string,object> D(params object[] pairs) { var d=new Dictionary<string,object>(); for(int i=0;i<pairs.Length;i+=2)d[(string)pairs[i]]=pairs[i+1]; return d; }
        private static Dictionary<string,object> Category(string id,string name) { return D("id",id,"name",name,"sortKey","a1","createdAt",Repository.Now(),"updatedAt",Repository.Now(),"deletedAt",null); }
        private static Dictionary<string,object> Section(string id,string categoryId) { var d=Category(id,"논문"); d["categoryId"]=categoryId; return d; }
        private static Dictionary<string,object> TaskRow(string id,string categoryId,string sectionId) { var d=D("id",id,"categoryId",categoryId,"sectionId",sectionId,"title","논문 읽기 — 한글 테스트","notes","Methods 정리\n두 번째 줄","sortKey","a1","scheduledDate","2026-09-11","scheduledStartMinute",null,"scheduledEndMinute",null,"deadlineDate","2026-09-15","ddayEnabled",true,"completedAt",null,"createdAt",Repository.Now(),"updatedAt",Repository.Now(),"deletedAt",null); return d; }
        private static Dictionary<string,object> Change(string entity,Dictionary<string,object> row) { return D("entity",entity,"value",row); }
        private static object Mutate(Repository r,params Dictionary<string,object>[] changes) { return r.Call("mutation",D("changes",changes)); }
        private static Dictionary<string,object> Normalize(Repository r,object x) { return Repository.Obj(r.Json.DeserializeObject(r.Json.Serialize(x))); }
        private static List<Dictionary<string,object>> Rows(Repository r,string entity) { var data=Normalize(r,r.Call("snapshot",D())); return ((IList)data[entity]).Cast<object>().Select(Repository.Obj).ToList(); }
        private static List<Dictionary<string,object>> Pending(Repository r) { return ((IList)r.Json.DeserializeObject(r.Json.Serialize(r.Call("sync.pending",D())))).Cast<object>().Select(Repository.Obj).ToList(); }
        private static void Assert(bool ok,string name) { if(!ok) throw new Exception("FAILED: "+name); Passed.Add(name); }
        private static void Reject(Action action,string name) { bool rejected=false; try { action(); } catch(ArgumentException) { rejected=true; } catch(IOException) { rejected=true; } Assert(rejected,name); }
        private static void MigrationTests(string outputDirectory,int initialVersion) {
            string label="v"+initialVersion;
            string folder=Path.Combine(outputDirectory,"migration-"+label); Directory.CreateDirectory(folder);
            string path=Path.Combine(folder,"slate.db"); string now=Repository.Now();
            var legacy=TaskRow("legacy-task","inbox",null); if(initialVersion==1) legacy.Remove("ddayEnabled"); legacy.Remove("scheduledStartMinute"); legacy.Remove("scheduledEndMinute");
            string payload=new JavaScriptSerializer().Serialize(legacy);
            string encrypted=Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes("legacy-setting-value"),Encoding.UTF8.GetBytes("Slate.Settings.v1"),DataProtectionScope.CurrentUser));
            using(var old=new Sqlite(path)) {
                old.Execute("CREATE TABLE categories(id TEXT PRIMARY KEY,name TEXT NOT NULL,sort_key TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,deleted_at TEXT)");
                old.Execute("CREATE TABLE sections(id TEXT PRIMARY KEY,category_id TEXT NOT NULL REFERENCES categories(id),name TEXT NOT NULL,sort_key TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,deleted_at TEXT)");
                old.Execute("CREATE TABLE tasks(id TEXT PRIMARY KEY,category_id TEXT NOT NULL REFERENCES categories(id),section_id TEXT REFERENCES sections(id),title TEXT NOT NULL,notes TEXT NOT NULL,sort_key TEXT NOT NULL,scheduled_date TEXT,deadline_date TEXT,completed_at TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,deleted_at TEXT)");
                old.Execute("CREATE TABLE sync_outbox(id INTEGER PRIMARY KEY AUTOINCREMENT,entity TEXT NOT NULL,entity_id TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,acknowledged_at TEXT)");
                old.Execute("CREATE TABLE sync_state(key TEXT PRIMARY KEY,protected_value TEXT)");
                old.Execute("INSERT INTO categories VALUES('inbox','기존 수집함','a0',?,?,NULL)",now,now);
                old.Execute("INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",legacy["id"],legacy["categoryId"],legacy["sectionId"],legacy["title"],legacy["notes"],legacy["sortKey"],legacy["scheduledDate"],legacy["deadlineDate"],legacy["completedAt"],legacy["createdAt"],legacy["updatedAt"],legacy["deletedAt"]);
                old.Execute("INSERT INTO sync_outbox(entity,entity_id,payload,created_at,acknowledged_at) VALUES('tasks','legacy-task',?,?,NULL)",payload,now);
                old.Execute("INSERT INTO sync_outbox(entity,entity_id,payload,created_at,acknowledged_at) VALUES('tasks','legacy-task',?,?,?)",payload,now,now);
                old.Execute("INSERT INTO sync_state VALUES('migration.secret',?)",encrypted);
                if(initialVersion==2) { old.Execute("ALTER TABLE tasks ADD COLUMN dday_enabled INTEGER NOT NULL DEFAULT 0 CHECK(dday_enabled IN (0,1) AND (dday_enabled=0 OR deadline_date IS NOT NULL))"); old.Execute("UPDATE tasks SET dday_enabled=1 WHERE id='legacy-task'"); }
                old.Execute("PRAGMA user_version="+initialVersion);
            }
            using(var upgraded=new Repository(folder)) {
                var row=Rows(upgraded,"tasks")[0];
                Assert(row["ddayEnabled"] is bool && (bool)row["ddayEnabled"]==(initialVersion==2) && (string)row["title"]==(string)legacy["title"] && (string)row["notes"]==(string)legacy["notes"],label+" task content and D-Day survive upgrade");
                Assert(row["scheduledStartMinute"]==null && row["scheduledEndMinute"]==null,label+" time fields default to JSON null");
                var pending=Pending(upgraded);
                Assert(pending.Count==1 && Convert.ToInt64(pending[0]["id"])==1 && pending[0].ContainsKey("legacyDdayMissing")== (initialVersion==1) && (bool)pending[0]["legacyScheduleTimeMissing"] && Repository.Obj(pending[0]["payload"])["scheduledStartMinute"]==null && Repository.Obj(pending[0]["payload"])["scheduledEndMinute"]==null,label+" pending revision retains ID and supplies normalized time plus wire-compatibility metadata");
                Assert((string)upgraded.Call("settings.get",D("key","migration.secret"))=="legacy-setting-value",label+" encrypted settings survive schema migration");
                using(var raw=new Sqlite(path)) {
                    Assert(Convert.ToInt64(raw.Query("PRAGMA user_version")[0]["user_version"])==3,label+" successful migration advances schema version to 3");
                    Assert(raw.Query("SELECT * FROM sync_outbox").Count==2 && (string)raw.Query("SELECT payload FROM sync_outbox WHERE id=1")[0]["payload"]==payload && (string)raw.Query("SELECT protected_value FROM sync_state")[0]["protected_value"]==encrypted,"migration leaves pending and acknowledged payload history plus ciphertext byte-for-byte unchanged");
                    Reject(delegate {raw.Execute("UPDATE tasks SET scheduled_start_minute=60 WHERE id='legacy-task'");},label+" migrated table enforces the paired time constraint");
                }
            }
            string[] backups=Directory.GetFiles(Path.Combine(folder,"backups"),"*.db");
            Assert(backups.Length==1,label+" migration automatically creates one backup before schema mutation");
            using(var before=new Sqlite(backups[0])) {
                Assert(Convert.ToInt64(before.Query("PRAGMA user_version")[0]["user_version"])==initialVersion && !before.Query("PRAGMA table_info(tasks)").Any(delegate(Dictionary<string,object> c) {return (string)c["name"]=="scheduled_start_minute";}) && (string)before.Query("SELECT payload FROM sync_outbox WHERE id=1")[0]["payload"]==payload,label+" migration backup contains original schema and pending data");
            }
            using(var reopened=new Repository(folder)) Assert(Rows(reopened,"tasks").Count==1 && Pending(reopened).Count==1,label+" to v3 reopen is idempotent and preserves upgraded data");
            Assert(Directory.GetFiles(Path.Combine(folder,"backups"),"*.db").Length==1,label+" to v3 reopen does not repeat migration or automatic backup");
            string future=Path.Combine(outputDirectory,"future-version-"+label); Directory.CreateDirectory(future);
            using(var raw=new Sqlite(Path.Combine(future,"slate.db"))) { raw.Execute("CREATE TABLE future_marker(value TEXT)"); raw.Execute("INSERT INTO future_marker VALUES('retain me')"); raw.Execute("PRAGMA user_version=99"); }
            Reject(delegate {using(var unsupported=new Repository(future)) {}},"future schema version is refused");
            using(var raw=new Sqlite(Path.Combine(future,"slate.db"))) Assert(Convert.ToInt64(raw.Query("PRAGMA user_version")[0]["user_version"])==99 && (string)raw.Query("SELECT value FROM future_marker")[0]["value"]=="retain me" && raw.Query("SELECT name FROM sqlite_master WHERE name='tasks'").Count==0,"future schema refusal leaves version and existing contents intact");
        }
        private static void ScheduleTimeTests(string outputDirectory) {
            string folder=Path.Combine(outputDirectory,"schedule-validation");
            using(var r=new Repository(folder)) {
                var task=TaskRow("timed","inbox",null); task["scheduledStartMinute"]=601; task["scheduledEndMinute"]=1440; Mutate(r,Change("tasks",task));
                var saved=Rows(r,"tasks")[0]; var payload=Repository.Obj(Pending(r)[0]["payload"]);
                Assert(saved["scheduledStartMinute"] is int && (int)saved["scheduledStartMinute"]==601 && (int)saved["scheduledEndMinute"]==1440 && (int)payload["scheduledStartMinute"]==601,"minute precision including 24:00 persists as JSON integers in snapshot and outbox");
                object[][] invalidTimes={new object[]{null,60},new object[]{60,null},new object[]{-1,60},new object[]{60,60},new object[]{61,60},new object[]{60,1441},new object[]{60.5,90},new object[]{"60",90},new object[]{true,90}};
                for(int i=0;i<invalidTimes.Length;i++) {
                    var invalid=TaskRow("invalid-time","inbox",null); invalid["scheduledStartMinute"]=invalidTimes[i][0]; invalid["scheduledEndMinute"]=invalidTimes[i][1];
                    Reject(delegate {Mutate(r,Change("categories",Category("timeRollback","rollback")),Change("tasks",invalid));},"invalid schedule time pair rejected case "+i);
                }
                var missingDate=new Dictionary<string,object>(task); missingDate["scheduledDate"]=null;
                Reject(delegate {Mutate(r,Change("tasks",missingDate));},"time range requires a scheduled date");
                var partial=new Dictionary<string,object>(task); partial.Remove("scheduledEndMinute");
                Reject(delegate {Mutate(r,Change("tasks",partial));},"partially missing time fields are not treated as legacy data");
                Assert(Rows(r,"tasks").Count==1 && !Rows(r,"categories").Any(delegate(Dictionary<string,object> row) {return (string)row["id"]=="timeRollback";}) && Pending(r).Count==1,"all invalid time batches preserve existing data and create no sibling rows or revisions");
                using(var raw=new Sqlite(r.DatabasePath)) {
                    Reject(delegate {raw.Execute("UPDATE tasks SET scheduled_start_minute=NULL WHERE id='timed'");},"SQLite prevents half-empty time ranges");
                    Reject(delegate {raw.Execute("UPDATE tasks SET scheduled_start_minute=10.5 WHERE id='timed'");},"SQLite prevents fractional minute values");
                    Reject(delegate {raw.Execute("UPDATE tasks SET scheduled_end_minute=1441 WHERE id='timed'");},"SQLite prevents end times beyond 24:00");
                    Reject(delegate {raw.Execute("UPDATE tasks SET scheduled_date=NULL WHERE id='timed'");},"SQLite prevents orphaned time ranges without dates");
                }
                var remote=new Dictionary<string,object>(task); remote["scheduledStartMinute"]=30; remote["scheduledEndMinute"]=90;
                r.Call("sync.merge",D("changes",new[]{Change("tasks",remote)}));
                Assert((int)Rows(r,"tasks")[0]["scheduledStartMinute"]==601 && Pending(r).Count==1,"remote time changes cannot overwrite a dirty local task");
                r.Call("sync.ack",D("ids",Pending(r).Select(delegate(Dictionary<string,object> p) {return p["id"];}).ToArray()));
                var legacy=new Dictionary<string,object>(task); legacy.Remove("scheduledStartMinute"); legacy.Remove("scheduledEndMinute"); legacy["title"]="legacy remote time edit";
                r.Call("sync.merge",D("changes",new[]{Change("tasks",legacy)}));
                Assert((int)Rows(r,"tasks")[0]["scheduledStartMinute"]==601 && (int)Rows(r,"tasks")[0]["scheduledEndMinute"]==1440 && Pending(r).Count==0,"legacy remote edits preserve existing time ranges without creating outbox revisions");
                legacy["title"]="legacy local time edit"; Mutate(r,Change("tasks",legacy));
                Assert((int)Rows(r,"tasks")[0]["scheduledStartMinute"]==601 && (int)Repository.Obj(Pending(r)[0]["payload"])["scheduledEndMinute"]==1440,"legacy local edits preserve time ranges in immutable outbox payloads");
                r.Call("sync.ack",D("ids",Pending(r).Select(delegate(Dictionary<string,object> p) {return p["id"];}).ToArray()));
                legacy["scheduledDate"]=null;
                Reject(delegate {r.Call("sync.merge",D("changes",new[]{Change("tasks",legacy)}));},"legacy remote date removal cannot silently erase an existing time block");
                remote["scheduledStartMinute"]=null; remote["scheduledEndMinute"]=null; remote["scheduledDate"]=null;
                r.Call("sync.merge",D("changes",new[]{Change("tasks",remote)}));
                Assert(Rows(r,"tasks")[0]["scheduledStartMinute"]==null && Rows(r,"tasks")[0]["scheduledEndMinute"]==null && Rows(r,"tasks")[0]["scheduledDate"]==null && Pending(r).Count==0,"explicit remote time and date clear persists without an outbox");
                Mutate(r,Change("tasks",task)); task["deletedAt"]=Repository.Now(); Mutate(r,Change("tasks",task));
                Assert((int)Rows(r,"tasks")[0]["scheduledStartMinute"]==601 && Rows(r,"tasks")[0]["deletedAt"]!=null,"time blocks survive soft deletion");
                task["deletedAt"]=null; Mutate(r,Change("tasks",task));
                string backupPath=(string)Normalize(r,r.Call("backup",D()))["path"];
                using(var backup=new Sqlite(backupPath)) { var row=backup.Query("SELECT scheduled_start_minute,scheduled_end_minute FROM tasks WHERE id='timed'")[0]; Assert(Convert.ToInt64(row["scheduled_start_minute"])==601 && Convert.ToInt64(row["scheduled_end_minute"])==1440,"independent SQLite backups contain committed time ranges"); }
            }
            using(var reopened=new Repository(folder)) Assert((int)Rows(reopened,"tasks")[0]["scheduledStartMinute"]==601 && (int)Rows(reopened,"tasks")[0]["scheduledEndMinute"]==1440 && Rows(reopened,"tasks")[0]["deletedAt"]==null && Pending(reopened).Count==3,"restored time blocks and three immutable revisions survive restart");
        }
        private static void DdayTests(string outputDirectory) {
            string folder=Path.Combine(outputDirectory,"dday-validation");
            using(var r=new Repository(folder)) {
                var task=TaskRow("dday","inbox",null); Mutate(r,Change("tasks",task));
                Assert(Rows(r,"tasks")[0]["ddayEnabled"] is bool && (bool)Rows(r,"tasks")[0]["ddayEnabled"] && (bool)Repository.Obj(Pending(r)[0]["payload"])["ddayEnabled"],"D-Day saves and enters outbox as a real boolean");
                var invalid=TaskRow("badDday","inbox",null); invalid["deadlineDate"]=null;
                Reject(delegate {Mutate(r,Change("categories",Category("ddayRollback","rollback")),Change("tasks",invalid));},"enabled D-Day without a deadline is rejected");
                Assert(!Rows(r,"categories").Any(delegate(Dictionary<string,object> row) {return (string)row["id"]=="ddayRollback";}) && Pending(r).Count==1,"invalid D-Day batch retains neither sibling changes nor outbox revisions");
                invalid["deadlineDate"]="2026-09-15"; invalid["ddayEnabled"]=1;
                Reject(delegate {Mutate(r,Change("tasks",invalid));},"numeric D-Day flags are rejected at the bridge boundary");
                using(var raw=new Sqlite(r.DatabasePath)) {
                    Reject(delegate {raw.Execute("UPDATE tasks SET dday_enabled=2 WHERE id='dday'");},"SQLite constraint rejects D-Day integers other than zero or one");
                    Reject(delegate {raw.Execute("UPDATE tasks SET deadline_date=NULL WHERE id='dday'");},"SQLite constraint prevents removing an enabled D-Day deadline");
                }
                r.Call("sync.ack",D("ids",Pending(r).Select(delegate(Dictionary<string,object> p) {return p["id"];}).ToArray()));
                var legacyRemote=new Dictionary<string,object>(task); legacyRemote.Remove("ddayEnabled"); legacyRemote["title"]="legacy remote title";
                r.Call("sync.merge",D("changes",new[]{Change("tasks",legacyRemote)}));
                Assert((bool)Rows(r,"tasks")[0]["ddayEnabled"] && (string)Rows(r,"tasks")[0]["title"]=="legacy remote title","legacy remote edit preserves an existing D-Day flag");
                task["ddayEnabled"]=false; task["deadlineDate"]=null; r.Call("sync.merge",D("changes",new[]{Change("tasks",task)}));
                Assert(!(bool)Rows(r,"tasks")[0]["ddayEnabled"] && Rows(r,"tasks")[0]["deadlineDate"]==null && Pending(r).Count==0,"explicit remote D-Day disable and removed date persist without an outbox");
                task["ddayEnabled"]=true; task["deadlineDate"]="2026-10-11"; Mutate(r,Change("tasks",task));
                task["deletedAt"]=Repository.Now(); Mutate(r,Change("tasks",task));
                Assert((bool)Rows(r,"tasks")[0]["ddayEnabled"] && Rows(r,"tasks")[0]["deletedAt"]!=null,"D-Day designation survives soft deletion");
                task["deletedAt"]=null; Mutate(r,Change("tasks",task));
                string backupPath=(string)Normalize(r,r.Call("backup",D()))["path"];
                using(var backup=new Sqlite(backupPath)) Assert(Convert.ToInt64(backup.Query("SELECT dday_enabled FROM tasks WHERE id='dday'")[0]["dday_enabled"])==1,"consistent backups retain D-Day designation");
            }
            using(var reopened=new Repository(folder)) Assert((bool)Rows(reopened,"tasks")[0]["ddayEnabled"] && Rows(reopened,"tasks")[0]["deletedAt"]==null && (string)Rows(reopened,"tasks")[0]["deadlineDate"]=="2026-10-11","D-Day designation, restored state and target date survive restart");
        }
        private static void PathTests() {
            Repository.CheckPath(@"C:\Slate-path-validation\synthetic");
            Assert(true,"ordinary C drive paths remain supported");
            Repository.CheckPath(@"D:\Slate-path-validation\synthetic");
            Assert(true,"ordinary D drive paths are supported");
            Repository.CheckPath(@"d:\Slate-path-validation\synthetic");
            Assert(true,"drive validation is case insensitive");
            // Rejection happens before DirectoryInfo probes: these drives/shares are never accessed.
            Reject(delegate {Repository.CheckPath(@"S:\Slate-blocked");},"S drive is rejected before filesystem access");
            Reject(delegate {Repository.CheckPath(@"T:\Slate-blocked");},"T drive is rejected before filesystem access");
            Reject(delegate {Repository.CheckPath(@"E:\Slate-blocked");},"other drives are rejected before filesystem access");
            Reject(delegate {Repository.CheckPath(@"\\example.invalid\Slate-blocked");},"UNC paths are rejected before filesystem access");
        }
        internal static int Run(string outputDirectory) {
            Repository.CheckPath(outputDirectory); Directory.CreateDirectory(outputDirectory); string databaseFolder=Path.Combine(outputDirectory,"data");
            string report=Path.Combine(outputDirectory,"native-self-test.json");
            try {
                PathTests();
                MigrationTests(outputDirectory,1);
                MigrationTests(outputDirectory,2);
                ScheduleTimeTests(outputDirectory);
                DdayTests(outputDirectory);
                CommandTests(outputDirectory);
                ActivityTests(outputDirectory);
                ProjectLifecycleTests(outputDirectory);
                KeepBothTests(outputDirectory);
                string backupPath;
                using(var r=new Repository(databaseFolder)) {
                    Assert(Rows(r,"categories").Count==1 && (string)Rows(r,"categories")[0]["id"]=="inbox","deterministic inbox seed");
                    var category=Category("cat1","박사과정"); var section=Section("section1","cat1"); var task=TaskRow("task1","cat1","section1");
                    Mutate(r,Change("tasks",task),Change("sections",section),Change("categories",category));
                    Assert(Rows(r,"tasks").Count==1 && (string)Rows(r,"tasks")[0]["title"]==(string)task["title"],"atomic parent-first creation and Korean text");
                    Assert(Pending(r).Count==3,"local writes enqueue one immutable revision each");
                    task["title"]="수정한 논문"; task["notes"]="새 메모"; task["completedAt"]=Repository.Now();
                    Mutate(r,Change("tasks",task));
                    var pending=Pending(r);
                    Assert(pending.Count==4 && (string)Repository.Obj(pending[2]["payload"])["title"]=="논문 읽기 — 한글 테스트","previous outbox payload remains immutable after editing");
                    Assert((string)Rows(r,"tasks")[0]["completedAt"]==(string)task["completedAt"],"completion is persistent task data");
                    var remote=TaskRow("task1","cat1","section1"); remote["title"]="서버 값";
                    r.Call("sync.merge",D("changes",new[]{Change("tasks",remote)}));
                    Assert((string)Rows(r,"tasks")[0]["title"]=="수정한 논문" && Pending(r).Count==4,"remote merge preserves dirty local entity");
                    r.Call("sync.ack",D("ids",new[]{pending[2]["id"]}));
                    Assert(Pending(r).Count==3 && Pending(r).Any(delegate(Dictionary<string,object> p) {return Convert.ToInt64(p["id"])==Convert.ToInt64(pending[3]["id"]);}),"acknowledging old revision leaves new revision queued");
                    r.Call("sync.ack",D("ids",Pending(r).Select(delegate(Dictionary<string,object> p) {return p["id"];}).ToArray()));
                    Assert(Pending(r).Count==0,"exact revision acknowledgement clears pending view");
                    remote["updatedAt"]="2020-01-01T00:00:00.000Z";
                    r.Call("sync.merge",D("changes",new[]{Change("tasks",remote)}));
                    Assert((string)Rows(r,"tasks")[0]["title"]=="서버 값" && Pending(r).Count==0,"server authoritative merge ignores client-clock ordering and creates no outbox");
                    category["deletedAt"]=Repository.Now();
                    r.Call("sync.merge",D("changes",new[]{Change("categories",category)}));
                    Assert(Rows(r,"categories").Any(delegate(Dictionary<string,object> row) {return (string)row["id"]=="cat1" && row["deletedAt"]!=null;}),"remote parent tombstone can arrive before child tombstone pages");
                    var liveInbox=Rows(r,"categories").First(delegate(Dictionary<string,object> row) {return (string)row["id"]=="inbox";});
                    Mutate(r,Change("categories",liveInbox));
                    Assert(Pending(r).Count==1,"unrelated local edits still work between remote parent and child pages");
                    r.Call("sync.ack",D("ids",Pending(r).Select(delegate(Dictionary<string,object> p) {return p["id"];}).ToArray()));
                    category["deletedAt"]=null;
                    r.Call("sync.merge",D("changes",new[]{Change("categories",category)}));
                    var invalid=TaskRow("badTask","missingParent",null);
                    Reject(delegate {Mutate(r,Change("categories",Category("rollbackCat","실패 예정")),Change("tasks",invalid));},"foreign-key violation aborts transaction");
                    Assert(!Rows(r,"categories").Any(delegate(Dictionary<string,object> row) {return (string)row["id"]=="rollbackCat";}) && Pending(r).Count==0,"failed transaction rolls back entity and outbox together");
                    invalid=TaskRow("badSection","inbox","section1");
                    Reject(delegate {Mutate(r,Change("tasks",invalid));},"mismatched section/category is rejected");
                    Assert(Rows(r,"tasks").Count==1 && Pending(r).Count==0,"relationship validation rollback is complete");
                    var badDate=TaskRow("badDate","inbox",null); badDate["scheduledDate"]="2026-02-30";
                    Reject(delegate {Mutate(r,Change("tasks",badDate));},"invalid calendar date rejected");
                    Reject(delegate {Mutate(r,Change("tasks; DROP TABLE tasks",remote));},"SQL entity injection rejected by allowlist");
                    var blank=TaskRow("blank","inbox",null); blank["title"]="  ";
                    Reject(delegate {Mutate(r,Change("tasks",blank));},"empty task title rejected");
                    var inbox=Rows(r,"categories")[0]; inbox["deletedAt"]=Repository.Now();
                    Reject(delegate {Mutate(r,Change("categories",inbox));},"inbox cannot be soft-deleted");
                    remote["deletedAt"]=Repository.Now(); Mutate(r,Change("tasks",remote));
                    Assert(Rows(r,"tasks").Count==1 && Rows(r,"tasks")[0]["deletedAt"]!=null,"soft delete retains row and tombstone");
                    remote["deletedAt"]=null; remote["completedAt"]=null; Mutate(r,Change("tasks",remote));
                    Assert(Rows(r,"tasks")[0]["deletedAt"]==null,"soft-deleted task can be restored");
                    r.Call("settings.set",D("key","test.session","value","secret-example-123"));
                    Assert((string)r.Call("settings.get",D("key","test.session"))=="secret-example-123","DPAPI settings round trip");
                    using(var raw=new Sqlite(r.DatabasePath)) {
                        Assert((string)raw.Query("SELECT protected_value FROM sync_state WHERE key=?","test.session")[0]["protected_value"]!="secret-example-123","session storage is encrypted");
                        Assert(Convert.ToInt64(raw.Query("SELECT count(*) AS n FROM sync_outbox WHERE acknowledged_at IS NOT NULL")[0]["n"])==5,"acknowledged outbox history is retained");
                        Assert((string)raw.Query("PRAGMA integrity_check")[0]["integrity_check"]=="ok","SQLite integrity check");
                    }
                    backupPath=(string)Normalize(r,r.Call("backup",D()))["path"];
                    Assert(File.Exists(backupPath),"consistent backup creates a new file");
                    using(var backup=new Sqlite(backupPath)) Assert(Convert.ToInt64(backup.Query("SELECT count(*) AS n FROM tasks")[0]["n"])==1,"backup includes committed task data");
                    r.Call("settings.set",D("key","test.session","value",null));
                    Assert(r.Call("settings.get",D("key","test.session"))==null,"clearing setting retains nullable state");
                }
                using(var reopened=new Repository(databaseFolder)) {
                    Assert(Rows(reopened,"categories").Count==2 && Rows(reopened,"sections").Count==1 && Rows(reopened,"tasks").Count==1,"all entities survive close and reopen");
                    Assert(Pending(reopened).Count==2,"pending outbox survives restart");
                }
                var json=new JavaScriptSerializer(); File.WriteAllText(report,json.Serialize(new {passed=true,count=Passed.Count,checks=Passed,databaseDirectory=databaseFolder,backupPath=backupPath,completedAt=Repository.Now()}),new UTF8Encoding(false));
                return 0;
            } catch(Exception ex) {
                File.WriteAllText(report,new JavaScriptSerializer().Serialize(new {passed=false,count=Passed.Count,checks=Passed,error=ex.ToString(),completedAt=Repository.Now()}),new UTF8Encoding(false)); return 1;
            }
        }
    }
}
