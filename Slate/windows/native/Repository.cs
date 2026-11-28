using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace Slate {
    internal sealed partial class Repository : IDisposable {
        internal const string Version="0.7.39";
        private const int SchemaVersion=3;
        private const string TimeRangeCheck="CHECK((scheduled_start_minute IS NULL AND scheduled_end_minute IS NULL) OR (scheduled_start_minute IS NOT NULL AND scheduled_end_minute IS NOT NULL AND typeof(scheduled_start_minute)='integer' AND typeof(scheduled_end_minute)='integer' AND scheduled_start_minute>=0 AND scheduled_start_minute<scheduled_end_minute AND scheduled_end_minute<=1440 AND scheduled_date IS NOT NULL))";
        internal readonly string DataDirectory;
        internal readonly string DatabasePath;
        private readonly Sqlite db;
        internal readonly JavaScriptSerializer Json=new JavaScriptSerializer { MaxJsonLength=16*1024*1024, RecursionLimit=64 };
        private static readonly string[] Tables={"categories","sections","tasks"};
        private static readonly string[] Common={"id","sortKey","createdAt","updatedAt","deletedAt"};
        private static readonly byte[] Entropy=Encoding.UTF8.GetBytes("Slate.Settings.v1");
        internal static void CheckPath(string path) {
            string full=Path.GetFullPath(path);
            if(!full.StartsWith("C:\\",StringComparison.OrdinalIgnoreCase) && !full.StartsWith("D:\\",StringComparison.OrdinalIgnoreCase)) throw new IOException("Slate 데이터와 프로그램은 C: 또는 D: 드라이브의 일반 폴더에서 사용할 수 있습니다.");
            // Refuse directory junctions as they can redirect a seemingly safe path onto another drive.
            DirectoryInfo current=new DirectoryInfo(full);
            while(current!=null) { if(current.Exists && (current.Attributes & FileAttributes.ReparsePoint)!=0) throw new IOException("연결 폴더 대신 C: 또는 D: 드라이브의 일반 폴더를 사용하세요."); current=current.Parent; }
        }
        internal Repository(string dataDirectory) {
            CheckPath(dataDirectory); DataDirectory=Path.GetFullPath(dataDirectory); Directory.CreateDirectory(DataDirectory);
            DatabasePath=Path.Combine(DataDirectory,"slate.db");
            if(File.Exists(DatabasePath) && (File.GetAttributes(DatabasePath)&FileAttributes.ReparsePoint)!=0) throw new IOException("데이터베이스 연결 파일은 허용되지 않습니다.");
            db=new Sqlite(DatabasePath);
            try { InitializeSchema(); } catch { db.Dispose(); throw; }
        }
        private void InitializeSchema() {
            int version=Convert.ToInt32(db.Query("PRAGMA user_version")[0]["user_version"]);
            if(version>SchemaVersion) throw new IOException("이 데이터베이스는 더 최신 Slate 버전에서 저장되었습니다. 최신 버전으로 실행하세요.");
            bool existing=db.Query("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('categories','sections','tasks','sync_outbox','sync_state') LIMIT 1").Count>0;
            if(version<SchemaVersion && existing) CreateBackup("before-v"+version+"-to-v"+SchemaVersion+"-");
            if(version==SchemaVersion && existing && db.Query("SELECT name FROM sqlite_master WHERE type='table' AND name='local_operations'").Count==0) CreateBackup("before-local-commands-");
            else if(version==SchemaVersion && existing && db.Query("SELECT name FROM sqlite_master WHERE type='table' AND name='sync_preserved_conflicts'").Count==0) CreateBackup("before-keep-both-");
            else if(version==SchemaVersion && existing && db.Query("SELECT name FROM sqlite_master WHERE type='table' AND name='sync_cache'").Count==0) CreateBackup("before-incremental-sync-");
            db.Transaction(delegate {
                db.Execute("CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort_key TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)");
                db.Execute("CREATE TABLE IF NOT EXISTS sections (id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id), name TEXT NOT NULL, sort_key TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)");
                db.Execute("CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id), section_id TEXT REFERENCES sections(id), title TEXT NOT NULL, notes TEXT NOT NULL, sort_key TEXT NOT NULL, scheduled_date TEXT, deadline_date TEXT, dday_enabled INTEGER NOT NULL DEFAULT 0 CHECK(dday_enabled IN (0,1) AND (dday_enabled=0 OR deadline_date IS NOT NULL)), completed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, scheduled_start_minute INTEGER, scheduled_end_minute INTEGER, "+TimeRangeCheck+")");
                db.Execute("CREATE TABLE IF NOT EXISTS sync_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, entity_id TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, acknowledged_at TEXT)");
                InitializeKeepBothStore();
                db.Execute("CREATE TABLE IF NOT EXISTS sync_state (key TEXT PRIMARY KEY, protected_value TEXT)");
                InitializeSyncStore();
                db.Execute("CREATE INDEX IF NOT EXISTS ix_outbox_pending ON sync_outbox(acknowledged_at,entity,entity_id)");
                db.Execute("CREATE INDEX IF NOT EXISTS ix_tasks_category ON tasks(category_id,section_id,sort_key)");
                db.Execute("CREATE INDEX IF NOT EXISTS ix_tasks_dates ON tasks(scheduled_date,deadline_date)");
                InitializeCommands();
                bool hasDday=db.Query("PRAGMA table_info(tasks)").Any(delegate(Dictionary<string,object> column) { return (string)column["name"]=="dday_enabled"; });
                if(!hasDday) {
                    if(version>=2) throw new IOException("Slate 데이터베이스 스키마가 올바르지 않습니다: D-Day 필드가 없습니다.");
                    db.Execute("ALTER TABLE tasks ADD COLUMN dday_enabled INTEGER NOT NULL DEFAULT 0 CHECK(dday_enabled IN (0,1) AND (dday_enabled=0 OR deadline_date IS NOT NULL))");
                }
                var columns=db.Query("PRAGMA table_info(tasks)");
                bool hasStart=columns.Any(delegate(Dictionary<string,object> column) { return (string)column["name"]=="scheduled_start_minute"; });
                bool hasEnd=columns.Any(delegate(Dictionary<string,object> column) { return (string)column["name"]=="scheduled_end_minute"; });
                if(hasStart!=hasEnd) throw new IOException("Slate 데이터베이스에 시간표 필드가 일부만 있습니다. 원본을 보존하고 백업을 확인하세요.");
                if(!hasStart || !hasEnd) {
                    if(version>=SchemaVersion) throw new IOException("Slate 데이터베이스 스키마가 올바르지 않습니다: 시간표 필드가 없습니다.");
                    if(!hasStart) db.Execute("ALTER TABLE tasks ADD COLUMN scheduled_start_minute INTEGER");
                    if(!hasEnd) db.Execute("ALTER TABLE tasks ADD COLUMN scheduled_end_minute INTEGER "+TimeRangeCheck);
                }
                if(version<SchemaVersion) db.Execute("PRAGMA user_version=3");
                string now=Now();
                db.Execute("INSERT OR IGNORE INTO categories(id,name,sort_key,created_at,updated_at,deleted_at) VALUES(?,?,?,?,?,NULL)","inbox","수집함","a0",now,now);
            });
        }
        private string CreateBackup(string prefix) {
            string folder=Path.Combine(DataDirectory,"backups"); CheckPath(folder); Directory.CreateDirectory(folder);
            string path=Path.Combine(folder,"slate-"+prefix+DateTime.UtcNow.ToString("yyyyMMdd-HHmmss-fff")+"-"+Guid.NewGuid().ToString("N").Substring(0,8)+".db");
            CheckPath(path); db.BackupTo(path); return path;
        }
        internal static string Now() { return DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ",CultureInfo.InvariantCulture); }
        internal static Dictionary<string,object> Obj(object value) { var obj=value as Dictionary<string,object>; if(obj==null) throw new ArgumentException("올바른 JSON 개체가 필요합니다."); return obj; }
        private static object Get(Dictionary<string,object> row,string key) { object value; if(!row.TryGetValue(key,out value)) throw new ArgumentException("필수 필드가 없습니다: "+key); return value; }
        private static string Text(Dictionary<string,object> row,string key,int max,bool nullable) { object raw=Get(row,key); if(raw==null && nullable) return null; string value=raw as string; if(value==null || value.Length>max || value.IndexOf('\0')>=0) throw new ArgumentException("잘못된 필드: "+key); return value; }
        private static void Nonempty(Dictionary<string,object> row,string key,int max) { if(String.IsNullOrWhiteSpace(Text(row,key,max,false))) throw new ArgumentException(key+" 값이 비어 있습니다."); }
        private static void Id(Dictionary<string,object> row,string key,bool nullable) { string s=Text(row,key,128,nullable); if(s!=null && !Regex.IsMatch(s,"^[A-Za-z0-9_-]{1,128}$")) throw new ArgumentException("잘못된 ID: "+key); }
        private static void Date(Dictionary<string,object> row,string key) { string s=Text(row,key,10,true); DateTime dt; if(s!=null && !DateTime.TryParseExact(s,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out dt)) throw new ArgumentException("잘못된 날짜: "+key); }
        private static void Timestamp(Dictionary<string,object> row,string key,bool nullable) { string s=Text(row,key,40,nullable); DateTimeOffset dt; if(s!=null && (!Regex.IsMatch(s,"^\\d{4}-\\d{2}-\\d{2}T") || !DateTimeOffset.TryParse(s,CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out dt))) throw new ArgumentException("잘못된 시각: "+key); }
        private static void ScheduleTime(Dictionary<string,object> row) {
            object start=Get(row,"scheduledStartMinute"),end=Get(row,"scheduledEndMinute");
            if(start==null && end==null) return;
            if((!(start is int) && !(start is long)) || (!(end is int) && !(end is long))) throw new ArgumentException("시간표의 시작과 끝은 함께 정수 분으로 지정해야 합니다.");
            long first=Convert.ToInt64(start),last=Convert.ToInt64(end);
            if(first<0 || first>=last || last>1440 || row["scheduledDate"]==null) throw new ArgumentException("시간표에는 예정일과 0~1440분 범위의 시작보다 늦은 종료 시간이 필요합니다.");
        }
        private static void Validate(string entity,Dictionary<string,object> row) {
            if(!Tables.Contains(entity)) throw new ArgumentException("허용되지 않은 entity입니다.");
            foreach(string field in Common) Get(row,field);
            Id(row,"id",false); Nonempty(row,"sortKey",512); Timestamp(row,"createdAt",false); Timestamp(row,"updatedAt",false); Timestamp(row,"deletedAt",true);
            if(entity=="categories") { Nonempty(row,"name",300); if((string)row["id"]=="inbox" && row["deletedAt"]!=null) throw new ArgumentException("수집함은 보관할 수 없습니다."); }
            if(entity=="sections") { Id(row,"categoryId",false); Nonempty(row,"name",300); }
            if(entity=="tasks") {
                Id(row,"categoryId",false); Id(row,"sectionId",true); Nonempty(row,"title",1000); Text(row,"notes",200000,false); Date(row,"scheduledDate"); Date(row,"deadlineDate"); Timestamp(row,"completedAt",true);
                if(!(Get(row,"ddayEnabled") is bool)) throw new ArgumentException("D-Day 사용 여부는 true 또는 false여야 합니다.");
                if((bool)row["ddayEnabled"] && row["deadlineDate"]==null) throw new ArgumentException("D-Day를 사용하려면 마감일이 필요합니다.");
                ScheduleTime(row);
            }
        }
        private static string DbName(string key) { return Regex.Replace(key,"[A-Z]",delegate(Match m) { return "_"+m.Value.ToLowerInvariant(); }); }
        private static string[] Fields(string entity) {
            if(entity=="categories") return new[]{"id","name","sortKey","createdAt","updatedAt","deletedAt"};
            if(entity=="sections") return new[]{"id","categoryId","name","sortKey","createdAt","updatedAt","deletedAt"};
            if(entity=="tasks") return new[]{"id","categoryId","sectionId","title","notes","sortKey","scheduledDate","scheduledStartMinute","scheduledEndMinute","deadlineDate","ddayEnabled","completedAt","createdAt","updatedAt","deletedAt"};
            throw new ArgumentException("허용되지 않은 entity입니다.");
        }
        private void Upsert(string entity,Dictionary<string,object> value) {
            string[] fields=Fields(entity); string columns=String.Join(",",fields.Select(DbName).ToArray());
            string placeholders=String.Join(",",fields.Select(delegate(string x) { return "?"; }).ToArray());
            // ON CONFLICT UPDATE retains FK relationships; REPLACE would remove and recreate the row.
            string updates=String.Join(",",fields.Skip(1).Select(delegate(string x) { string c=DbName(x); return c+"=excluded."+c; }).ToArray());
            db.Execute("INSERT INTO "+entity+"("+columns+") VALUES("+placeholders+") ON CONFLICT(id) DO UPDATE SET "+updates,fields.Select(delegate(string f) { return value[f]; }).ToArray());
        }
        private List<Dictionary<string,object>> Rows(string entity) {
            string cols=String.Join(",",Fields(entity).Select(delegate(string s) { return DbName(s)+" AS "+s; }).ToArray());
            var rows=db.Query("SELECT "+cols+" FROM "+entity+" ORDER BY sort_key COLLATE BINARY,id");
            if(entity=="tasks") foreach(var row in rows) row["ddayEnabled"]=Convert.ToInt64(row["ddayEnabled"])==1;
            return rows;
        }
        private object Snapshot() { return new {categories=Rows("categories"),sections=Rows("sections"),tasks=Rows("tasks")}; }
        private void CheckRelationships(List<KeyValuePair<string,Dictionary<string,object>>> changes,bool remote) {
            // Validate changed relationships against the final transaction state. A remote pull
            // can pause between parent and child pages; unrelated local edits must still work.
            foreach(var change in changes) {
                string table=change.Key; object id=change.Value["id"];
                if(table=="tasks" && db.Query("SELECT t.id FROM tasks t JOIN sections s ON s.id=t.section_id WHERE t.id=? AND s.category_id<>t.category_id LIMIT 1",id).Count>0) throw new ArgumentException("할 일의 섹션과 카테고리가 일치하지 않습니다.");
                if(remote) continue;
                if(table=="sections" && db.Query("SELECT t.id FROM tasks t JOIN sections s ON s.id=t.section_id WHERE s.id=? AND s.category_id<>t.category_id LIMIT 1",id).Count>0) throw new ArgumentException("섹션 이동 시 자식 할 일의 카테고리도 함께 변경해야 합니다.");
                if(table=="tasks" && db.Query("SELECT t.id FROM tasks t JOIN categories c ON c.id=t.category_id LEFT JOIN sections s ON s.id=t.section_id WHERE t.id=? AND t.deleted_at IS NULL AND (c.deleted_at IS NOT NULL OR s.deleted_at IS NOT NULL) LIMIT 1",id).Count>0) throw new ArgumentException("보관한 상위 항목에 활성 할 일을 저장할 수 없습니다.");
                if(table=="sections" && db.Query("SELECT s.id FROM sections s JOIN categories c ON c.id=s.category_id WHERE s.id=? AND s.deleted_at IS NULL AND c.deleted_at IS NOT NULL LIMIT 1",id).Count>0) throw new ArgumentException("보관한 카테고리에 활성 섹션을 저장할 수 없습니다.");
                if(table=="sections" && db.Query("SELECT t.id FROM tasks t JOIN sections s ON s.id=t.section_id WHERE s.id=? AND s.deleted_at IS NOT NULL AND t.deleted_at IS NULL LIMIT 1",id).Count>0) throw new ArgumentException("보관한 섹션에 활성 할 일이 남아 있습니다.");
                if(table=="categories" && (db.Query("SELECT s.id FROM sections s JOIN categories c ON c.id=s.category_id WHERE c.id=? AND c.deleted_at IS NOT NULL AND s.deleted_at IS NULL LIMIT 1",id).Count>0 || db.Query("SELECT t.id FROM tasks t JOIN categories c ON c.id=t.category_id WHERE c.id=? AND c.deleted_at IS NOT NULL AND t.deleted_at IS NULL LIMIT 1",id).Count>0)) throw new ArgumentException("보관한 카테고리에 활성 자식 항목이 남아 있습니다.");
            }
        }
        private object MutateLegacy(Dictionary<string,object> args,bool remote) {
            IList changes=Get(args,"changes") as IList; if(changes==null || changes.Count>5000) throw new ArgumentException("changes 배열이 필요합니다(최대 5000개).");
            var parsed=new List<KeyValuePair<string,Dictionary<string,object>>>();
            foreach(object item in changes) {
                var change=Obj(item); string entity=Text(change,"entity",20,false); var row=new Dictionary<string,object>(Obj(Get(change,"value")));
                if(entity=="tasks" && !row.ContainsKey("ddayEnabled")) {
                    // Older local payloads default off. A legacy remote edit must not
                    // overwrite a flag introduced by a newer client.
                    var current=remote?db.Query("SELECT dday_enabled FROM tasks WHERE id=?",Get(row,"id")):new List<Dictionary<string,object>>();
                    row["ddayEnabled"]=current.Count>0 && Convert.ToInt64(current[0]["dday_enabled"])==1;
                }
                if(entity=="tasks" && !row.ContainsKey("scheduledStartMinute") && !row.ContainsKey("scheduledEndMinute")) {
                    // An older full-row edit does not know about time blocks. Keep
                    // existing blocks; genuinely old/new rows start with nulls.
                    var current=db.Query("SELECT scheduled_start_minute,scheduled_end_minute FROM tasks WHERE id=?",Get(row,"id"));
                    row["scheduledStartMinute"]=current.Count>0?current[0]["scheduled_start_minute"]:null;
                    row["scheduledEndMinute"]=current.Count>0?current[0]["scheduled_end_minute"]:null;
                }
                Validate(entity,row); parsed.Add(new KeyValuePair<string,Dictionary<string,object>>(entity,row));
            }
            db.Transaction(delegate {
                foreach(string table in Tables) foreach(var change in parsed.Where(delegate(KeyValuePair<string,Dictionary<string,object>> c) { return c.Key==table; })) {
                    var row=change.Value;
                    if(remote && db.Query("SELECT id FROM sync_outbox WHERE entity=? AND entity_id=? AND acknowledged_at IS NULL LIMIT 1",table,row["id"]).Count>0) continue;
                    var syncBase=remote?null:SyncRow(table,row["id"]);
                    Upsert(table,row);
                    if(!remote) { var payload=Fields(table).ToDictionary(delegate(string field) { return field; },delegate(string field) { return row[field]; });
                        db.Execute("INSERT INTO sync_outbox(entity,entity_id,payload,created_at) VALUES(?,?,?,?)",table,row["id"],Json.Serialize(payload),Now());CaptureSyncBase(syncBase); }
                }
                CheckRelationships(parsed,remote);
            });
            return Snapshot();
        }
        private object Pending() {
            return db.Query("SELECT id,entity,entity_id AS entityId,payload FROM sync_outbox WHERE acknowledged_at IS NULL ORDER BY id").Select(delegate(Dictionary<string,object> row) {
                var payload=Obj(Json.DeserializeObject((string)row["payload"]));
                if((string)row["entity"]=="tasks" && !payload.ContainsKey("ddayEnabled")) {
                    // Do not rewrite stored history: old retry IDs must retain the
                    // exact wire shape used by their original mutation receipts.
                    row["legacyDdayMissing"]=true; payload["ddayEnabled"]=false;
                }
                if((string)row["entity"]=="tasks" && !payload.ContainsKey("scheduledStartMinute") && !payload.ContainsKey("scheduledEndMinute")) {
                    row["legacyScheduleTimeMissing"]=true;
                    payload["scheduledStartMinute"]=null; payload["scheduledEndMinute"]=null;
                }
                row["payload"]=payload;
                var bases=db.Query("SELECT payload FROM sync_bases WHERE outbox_id=?",row["id"]);
                row["baseKnown"]=bases.Count>0;row["base"]=bases.Count==0||bases[0]["payload"]==null?null:Json.DeserializeObject((string)bases[0]["payload"]);
                return row;
            }).ToList();
        }
        private string SettingGet(string key) {
            var rows=db.Query("SELECT protected_value FROM sync_state WHERE key=?",key);
            if(rows.Count==0 || rows[0]["protected_value"]==null) return null;
            try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String((string)rows[0]["protected_value"]),Entropy,DataProtectionScope.CurrentUser)); }
            catch(CryptographicException) { throw new IOException("이 설정은 저장한 Windows 사용자 계정에서만 복호화할 수 있습니다."); }
        }
        internal void StoreCalendarSettings(Dictionary<string,string> values) {
            if(values.Keys.Any(key=>key!="google.ical"&&!key.StartsWith("google.ical.",StringComparison.Ordinal)))throw new ArgumentException("Invalid calendar setting.");
            db.Transaction(delegate{foreach(var pair in values)Call("settings.set",new Dictionary<string,object>{{"key",pair.Key},{"value",pair.Value}});});
        }
        internal void StoreSharedCalendarSettings(Dictionary<string,string> values) {
            var allowed=new[]{"google.sharing.private","google.calendarIds","google.calendarId","google.calendarColors","google.multiCalendar"};
            if(values.Keys.Any(key=>!allowed.Contains(key)&&key!="google.ical"&&!key.StartsWith("google.ical.",StringComparison.Ordinal)))throw new ArgumentException("Invalid shared calendar setting.");
            db.Transaction(delegate{foreach(var pair in values)Call("settings.set",new Dictionary<string,object>{{"key",pair.Key},{"value",pair.Value}});});
        }
        internal object Call(string method,Dictionary<string,object> args) {
            switch(method) {
                case "sync.cache.get": return SyncCache(args,false);
                case "sync.cache.set": return SyncCache(args,true);
                case "sync.keepBoth": return KeepBoth(args);
                case "sync.resolve": return ResolveSync(args);
                case "snapshot": return Snapshot();
                case "mutation": return MutateCommand(args);
                case "sync.merge": return MutateLegacy(args,true);
                case "activity.page": return ActivityPage(args);
                case "activity.export": return ActivityExport(args);
                case "operations.list": case "history.list": return OperationsList(args);
                case "operations.undo": case "history.undo": return InvertOperation(args,false);
                case "operations.redo": case "history.redo": return InvertOperation(args,true);
                case "operations.undoPriority": return InvertOperation(args,false,true);
                case "sync.pending": return Pending();
                case "sync.ack": {
                    IList ids=Get(args,"ids") as IList; if(ids==null || ids.Count>10000) throw new ArgumentException("유효한 ids 배열이 필요합니다.");
                    var values=new List<long>(); foreach(object id in ids) { long v; if((!(id is int) && !(id is long)) || !Int64.TryParse(Convert.ToString(id,CultureInfo.InvariantCulture),out v) || v<1) throw new ArgumentException("잘못된 outbox ID입니다."); values.Add(v); }
                    db.Transaction(delegate { foreach(long id in values) db.Execute("UPDATE sync_outbox SET acknowledged_at=COALESCE(acknowledged_at,?) WHERE id=?",Now(),id); }); return new {acknowledged=values.Count};
                }
                case "settings.get": return SettingGet(Text(args,"key",200,false));
                case "settings.set": {
                    string key=Text(args,"key",200,false),value=Text(args,"value",1000000,true);
                    string encrypted=value==null?null:Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(value),Entropy,DataProtectionScope.CurrentUser));
                    db.Execute("INSERT INTO sync_state(key,protected_value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET protected_value=excluded.protected_value",key,encrypted); return true;
                }
                case "metadata": return new {dataDirectory=DataDirectory,databasePath=DatabasePath,version=Version,syncProtocol=4,keepBoth=0,calendarSharing=1,conflictPolicy="manual-review",preservedConflictCount=db.Query("SELECT count(*) AS n FROM sync_preserved_conflicts")[0]["n"],pendingCount=db.Query("SELECT count(*) AS n FROM sync_outbox WHERE acknowledged_at IS NULL")[0]["n"],capabilities=new {commands=1,fieldBaselines=1,operationHistory=1}};
                case "backup": {
                    return new {path=CreateBackup("")};
                }
                default: throw new ArgumentException("지원하지 않는 메서드: "+method);
            }
        }
        public void Dispose() { db.Dispose(); }
    }
}
