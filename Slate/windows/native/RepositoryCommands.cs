using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Security.Cryptography;
using System.Text;

namespace Slate {
    // Local-only command journal. This deliberately does not change the Supabase v3 wire schema.
    internal sealed partial class Repository {
        private void InitializeCommands() {
            db.Execute("CREATE TABLE IF NOT EXISTS local_operations (sequence INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT NOT NULL UNIQUE,command_id TEXT NOT NULL UNIQUE,label TEXT NOT NULL,created_at TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('applied','undone')),undoable INTEGER NOT NULL,redo_invalidated INTEGER NOT NULL DEFAULT 0,last_action INTEGER NOT NULL,effects TEXT NOT NULL)");
            db.Execute("CREATE TABLE IF NOT EXISTS local_command_receipts (command_id TEXT PRIMARY KEY,payload_hash TEXT NOT NULL,response TEXT NOT NULL,created_at TEXT NOT NULL)");
            db.Execute("CREATE TABLE IF NOT EXISTS local_operation_actions (sequence INTEGER PRIMARY KEY AUTOINCREMENT,command_id TEXT NOT NULL UNIQUE,operation_id TEXT NOT NULL,kind TEXT NOT NULL,effects TEXT NOT NULL,created_at TEXT NOT NULL)");
        }
        private static bool EqualValue(object a,object b) {
            if(a==null || b==null) return a==null && b==null;
            if((a is int || a is long) && (b is int || b is long)) return Convert.ToInt64(a)==Convert.ToInt64(b);
            return a.Equals(b);
        }
        private string Canonical(object value) {
            var dict=value as Dictionary<string,object>;
            if(dict!=null) return "{"+String.Join(",",dict.Keys.OrderBy(delegate(string k){return k;},StringComparer.Ordinal).Select(delegate(string k){return Json.Serialize(k)+":"+Canonical(dict[k]);}).ToArray())+"}";
            var list=value as IList;
            if(list!=null) return "["+String.Join(",",list.Cast<object>().Select(Canonical).ToArray())+"]";
            return Json.Serialize(value);
        }
        private string CommandHash(string method,Dictionary<string,object> args) {
            var payload=new Dictionary<string,object>(args); payload.Remove("clientCommandId"); payload.Remove("commandId");
            using(var hash=SHA256.Create()) return Convert.ToBase64String(hash.ComputeHash(Encoding.UTF8.GetBytes(method+"\n"+Canonical(payload))));
        }
        private static string CommandId(Dictionary<string,object> args) {
            object value;
            if(!args.TryGetValue("clientCommandId",out value) && !args.TryGetValue("commandId",out value)) return Guid.NewGuid().ToString("N");
            string id=value as string;
            if(String.IsNullOrWhiteSpace(id) || id.Length>128 || id.Any(Char.IsControl)) throw new ArgumentException("INVALID_REQUEST: 명령 ID가 올바르지 않습니다.");
            return id;
        }
        private bool Replay(string id,string hash,out object response) {
            response=null; var receipts=db.Query("SELECT payload_hash,response FROM local_command_receipts WHERE command_id=?",id);
            if(receipts.Count==0) return false;
            if((string)receipts[0]["payload_hash"]!=hash) throw new ArgumentException("IDEMPOTENCY_KEY_REUSED: 같은 명령 ID를 다른 변경에 사용할 수 없습니다.");
            response=Json.DeserializeObject(DecodeReceipt((string)receipts[0]["response"])); return true;
        }
        private static string EncodeReceipt(string json) {
            using(var output=new MemoryStream()) {
                using(var compression=new DeflateStream(output,CompressionMode.Compress,true)) {byte[] bytes=Encoding.UTF8.GetBytes(json);compression.Write(bytes,0,bytes.Length);}
                return "deflate:"+Convert.ToBase64String(output.ToArray());
            }
        }
        private static string DecodeReceipt(string value) {
            if(!value.StartsWith("deflate:",StringComparison.Ordinal)) return value;
            using(var input=new MemoryStream(Convert.FromBase64String(value.Substring(8))))
            using(var compression=new DeflateStream(input,CompressionMode.Decompress))
            using(var reader=new StreamReader(compression,Encoding.UTF8)) return reader.ReadToEnd();
        }
        private void SaveReceipt(string id,string hash,object response) {
            db.Execute("INSERT INTO local_command_receipts(command_id,payload_hash,response,created_at) VALUES(?,?,?,?)",id,hash,EncodeReceipt(Json.Serialize(response)),Now());
        }
        private Dictionary<string,object> ReadRow(string table,string id) {
            string cols=String.Join(",",Fields(table).Select(delegate(string s){return DbName(s)+" AS "+s;}).ToArray());
            var rows=db.Query("SELECT "+cols+" FROM "+table+" WHERE id=?",id);
            if(rows.Count==0) return null;
            if(table=="tasks") rows[0]["ddayEnabled"]=Convert.ToInt64(rows[0]["ddayEnabled"])==1;
            return rows[0];
        }
        private static string NewTimestamp(Dictionary<string,object> current) {
            var now=DateTimeOffset.UtcNow; DateTimeOffset previous;
            if(current!=null && DateTimeOffset.TryParse((string)current["updatedAt"],CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out previous) && previous>=now.AddMilliseconds(-1)) now=previous.AddMilliseconds(1);
            return now.ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ",CultureInfo.InvariantCulture);
        }
        private static bool ReservedCategory(string id) {return id=="slate_history_v1" || id=="slate_recovery_v1" || id=="slate_routines_v1";}
        private static int CodePoints(string value) {
            int count=0;
            for(int i=0;i<value.Length;i++,count++) {
                if(Char.IsHighSurrogate(value[i])) { if(i+1>=value.Length || !Char.IsLowSurrogate(value[i+1])) throw new ArgumentException("INVALID_NAME: 이름에 잘못된 Unicode 문자가 있습니다."); i++; }
                else if(Char.IsLowSurrogate(value[i])) throw new ArgumentException("INVALID_NAME: 이름에 잘못된 Unicode 문자가 있습니다.");
            }
            return count;
        }
        private static string TrimName(string value) {return System.Text.RegularExpressions.Regex.Replace(value,"^[\\u0009-\\u000D\\u0020\\u0085\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000]+|[\\u0009-\\u000D\\u0020\\u0085\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000]+$","");}
        private static string NormalizedName(string value) {return UnicodeNames.Fold(TrimName(value).Normalize(NormalizationForm.FormKC));}
        private void ValidateLocalNames(List<Dictionary<string,object>> effects) {
            foreach(var effect in effects) {
                string table=(string)effect["entity"]; if(table=="tasks") continue;
                var before=effect["before"] as Dictionary<string,object>; var after=Obj(effect["after"]);
                if(table=="categories" && ReservedCategory((string)after["id"])) continue;
                bool changed=before==null || !EqualValue(before["name"],after["name"]) || (table=="sections" && !EqualValue(before["categoryId"],after["categoryId"])) || (before["deletedAt"]!=null && after["deletedAt"]==null);
                if(!changed) continue; // A legacy duplicate/long name must not block an unrelated edit or a sync import.
                string name=(string)after["name"];
                if(String.IsNullOrWhiteSpace(name) || CodePoints(name)>80 || name.Any(Char.IsControl)) throw new ArgumentException("INVALID_NAME: 이름은 공백을 제외하고 1~80 Unicode 글자로 입력하세요.");
                string normalized=NormalizedName(name);
                foreach(var other in Rows(table)) {
                    if(EqualValue(other["id"],after["id"]) || (table=="categories" && ReservedCategory((string)other["id"]))) continue;
                    if(table=="sections" && !EqualValue(other["categoryId"],after["categoryId"])) continue;
                    // Tombstones reserve their names; do not silently merge or destroy archived records.
                    if(NormalizedName((string)other["name"])==normalized) throw new ArgumentException("NAME_CONFLICT: 같은 위치에 사용 중이거나 보관된 이름이 있습니다. 다른 이름을 입력하세요.");
                }
            }
        }
        private void Enqueue(string entity,Dictionary<string,object> row) {
            var payload=Fields(entity).ToDictionary(delegate(string field){return field;},delegate(string field){return row[field];});
            db.Execute("INSERT INTO sync_outbox(entity,entity_id,payload,created_at) VALUES(?,?,?,?)",entity,row["id"],Json.Serialize(payload),Now());
        }
        private object MutateCommand(Dictionary<string,object> args) {
            string commandId=CommandId(args),hash=CommandHash("mutation",args); object response=null;
            db.Transaction(delegate {
                if(Replay(commandId,hash,out response)) return;
                var changes=Get(args,"changes") as IList;
                if(changes==null || changes.Count>5000) throw new ArgumentException("changes 배열이 필요합니다(최대 5000개).");
                var effects=new List<Dictionary<string,object>>(); var seen=new HashSet<string>(StringComparer.Ordinal);
                foreach(object item in changes) {
                    var change=Obj(item); string entity=Text(change,"entity",20,false); var value=new Dictionary<string,object>(Obj(Get(change,"value")));
                    if(!Tables.Contains(entity)) throw new ArgumentException("허용되지 않은 entity입니다."); Id(value,"id",false);
                    string id=(string)value["id"];
                    if(!seen.Add(entity+"/"+id)) throw new ArgumentException("INVALID_REQUEST: 한 명령에 같은 항목을 두 번 변경할 수 없습니다.");
                    var current=ReadRow(entity,id); object rawBefore; bool hasBefore=change.TryGetValue("before",out rawBefore); var expected=rawBefore==null?null:Obj(rawBefore);
                    if(hasBefore && ((expected==null && current!=null) || (expected!=null && current==null))) throw new ArgumentException("STALE_CHANGE: 항목의 존재 상태가 변경되었습니다. 최신 내용을 확인하고 다시 시도하세요.");
                    Dictionary<string,object> row;
                    if(hasBefore && expected!=null) {
                        if(!EqualValue(Get(expected,"id"),id)) throw new ArgumentException("INVALID_REQUEST: 변경 전 항목 ID가 일치하지 않습니다.");
                        row=new Dictionary<string,object>(current);
                        foreach(string field in Fields(entity).Where(delegate(string f){return f!="id" && f!="updatedAt" && f!="createdAt";})) {
                            object previous=Get(expected,field),next=Get(value,field);
                            if(EqualValue(previous,next)) continue;
                            if(!EqualValue(current[field],previous)) throw new ArgumentException("STALE_CHANGE: 다른 변경과 충돌한 필드가 있습니다 ("+field+"). 최신 내용을 확인하고 다시 시도하세요.");
                            row[field]=next;
                        }
                    } else {
                        row=value;
                        if(entity=="tasks" && !row.ContainsKey("ddayEnabled")) row["ddayEnabled"]=false;
                        if(entity=="tasks" && !row.ContainsKey("scheduledStartMinute") && !row.ContainsKey("scheduledEndMinute")) {
                            row["scheduledStartMinute"]=current==null?null:current["scheduledStartMinute"]; row["scheduledEndMinute"]=current==null?null:current["scheduledEndMinute"];
                        }
                    }
                    if(entity!="tasks" && (current==null || !EqualValue(current["name"],Get(row,"name")))) row["name"]=TrimName(Text(row,"name",300,false));
                    row["updatedAt"]=NewTimestamp(current); if(current!=null) row["createdAt"]=current["createdAt"];
                    Validate(entity,row);
                    var touched=Fields(entity).Where(delegate(string f){return f!="id" && f!="updatedAt" && f!="createdAt" && (current==null || !EqualValue(current[f],row[f]));}).ToArray();
                    effects.Add(new Dictionary<string,object>{{"entity",entity},{"id",id},{"before",current},{"after",row},{"fields",touched}});
                }
                foreach(string table in Tables) foreach(var effect in effects.Where(delegate(Dictionary<string,object> e){return (string)e["entity"]==table;})) { var row=Obj(effect["after"]); var syncBase=SyncRow(table,row["id"]); Upsert(table,row); Enqueue(table,row); CaptureSyncBase(syncBase); }
                CheckRelationships(effects.Select(delegate(Dictionary<string,object> e){return new KeyValuePair<string,Dictionary<string,object>>((string)e["entity"],Obj(e["after"]));}).ToList(),false);
                ValidateLocalNames(effects);
                ValidateProjectLifecycle(effects.Select(e=>new KeyValuePair<string,Dictionary<string,object>>((string)e["entity"],Obj(e["after"]))));
                bool record=false; object option;
                if(args.TryGetValue("recordHistory",out option)) { if(!(option is bool)) throw new ArgumentException("INVALID_REQUEST: recordHistory는 true 또는 false여야 합니다."); record=(bool)option; }
                record=record && effects.Any(delegate(Dictionary<string,object> e){return ((string[])e["fields"]).Length>0;});
                string label="변경"; if(args.ContainsKey("historyLabel")) label=Text(args,"historyLabel",120,false); else if(args.ContainsKey("label")) label=Text(args,"label",120,false);
                if(String.IsNullOrWhiteSpace(label) || label.Any(Char.IsControl)) throw new ArgumentException("INVALID_REQUEST: 변경 이름이 올바르지 않습니다.");
                if(record) db.Execute("UPDATE local_operations SET redo_invalidated=1 WHERE state='undone'");
                AnnotateActivity(effects);
                long order=NextAction();
                db.Execute("INSERT INTO local_operations(id,command_id,label,created_at,state,undoable,last_action,effects) VALUES(?,?,?,?,'applied',?,?,?)",Guid.NewGuid().ToString("N"),commandId,label,Now(),record,order,Json.Serialize(effects));
                response=Snapshot(); SaveReceipt(commandId,hash,response);
            });
            return response;
        }
        private long NextAction() {return Convert.ToInt64(db.Query("SELECT COALESCE(MAX(last_action),0)+1 AS n FROM local_operations")[0]["n"]);}
        private List<Dictionary<string,object>> OperationEffects(Dictionary<string,object> operation) {return ((IList)Json.DeserializeObject((string)operation["effects"])).Cast<object>().Select(Obj).ToList();}
        private List<KeyValuePair<string,Dictionary<string,object>>> InverseRows(Dictionary<string,object> operation,bool redo) {
            var result=new List<KeyValuePair<string,Dictionary<string,object>>>();
            var lastAction=db.Query("SELECT effects FROM local_operation_actions WHERE operation_id=? ORDER BY sequence DESC LIMIT 1",operation["id"]);
            var previousEffects=lastAction.Count==0?new List<Dictionary<string,object>>():((IList)Json.DeserializeObject((string)lastAction[0]["effects"])).Cast<object>().Select(Obj).ToList();
            foreach(var effect in OperationEffects(operation)) {
                string entity=(string)effect["entity"],id=(string)effect["id"]; var current=ReadRow(entity,id);
                var before=effect["before"] as Dictionary<string,object>; var after=Obj(effect["after"]);
                if(current==null) throw new ArgumentException("UNDO_CONFLICT: 복구할 항목이 없습니다.");
                var expected=redo?before:after; var target=redo?after:before;
                var fields=((IList)effect["fields"]).Cast<string>().ToList();
                // A newly created entity is retained as a tombstone when undone. Validate
                // every original field so edits made after creation are never erased.
                if(before==null) {
                    expected=new Dictionary<string,object>(after); target=new Dictionary<string,object>(after);
                    if(redo) {
                        var previous=previousEffects.FirstOrDefault(delegate(Dictionary<string,object> e){return (string)e["entity"]==entity && EqualValue(Obj(e["after"])["id"],id);});
                        if(previous==null) throw new ArgumentException("UNDO_CONFLICT: 재실행에 필요한 복구 기록이 없습니다.");
                        expected["deletedAt"]=Obj(previous["after"])["deletedAt"];
                    } else target["deletedAt"]=NewTimestamp(current);
                }
                var row=new Dictionary<string,object>(current);
                foreach(string field in fields) {
                    if(field=="notes" && entity=="tasks" && before!=null && (string)operation["label"]=="우선순위 변경") {
                        row[field]=InversePriorityNotes((string)current[field],(string)expected[field],(string)target[field]); continue;
                    }
                    if(!EqualValue(current[field],expected[field])) throw new ArgumentException("UNDO_CONFLICT: 이후 변경된 필드가 있습니다 ("+field+"). 최신 내용을 확인하세요.");
                    row[field]=target[field];
                }
                row["updatedAt"]=NewTimestamp(current); Validate(entity,row); result.Add(new KeyValuePair<string,Dictionary<string,object>>(entity,row));
            }
            return result;
        }
        private object InvertOperation(Dictionary<string,object> args,bool redo,bool priorityOnly=false) {
            string commandId=CommandId(args),hash=CommandHash(priorityOnly?"undoPriority":redo?"redo":"undo",args); object response=null;
            db.Transaction(delegate {
                if(Replay(commandId,hash,out response)) return;
                string state=redo?"undone":"applied"; object rawId; string id=null;
                if(args.TryGetValue("id",out rawId) || args.TryGetValue("operationId",out rawId)) {id=rawId as string; if(String.IsNullOrEmpty(id) || id.Length>128) throw new ArgumentException("INVALID_REQUEST: 변경 기록 ID가 올바르지 않습니다.");}
                var found=priorityOnly?FindPriorityOperation(args):id==null?db.Query("SELECT * FROM local_operations WHERE state=? AND undoable=1 AND redo_invalidated=0 ORDER BY last_action DESC LIMIT 1",state):db.Query("SELECT * FROM local_operations WHERE id=? AND state=? AND undoable=1 AND redo_invalidated=0",id,state);
                if(found.Count==0) throw new ArgumentException("UNDO_UNAVAILABLE: 실행 취소 또는 재실행할 변경이 없습니다.");
                var operation=found[0]; var rows=InverseRows(operation,redo); var effects=new List<Dictionary<string,object>>();
                foreach(var pair in rows) effects.Add(new Dictionary<string,object>{{"entity",pair.Key},{"before",ReadRow(pair.Key,(string)pair.Value["id"])},{"after",pair.Value}});
                foreach(string table in Tables) foreach(var pair in rows.Where(delegate(KeyValuePair<string,Dictionary<string,object>> p){return p.Key==table;})) {var syncBase=SyncRow(table,pair.Value["id"]);Upsert(table,pair.Value);Enqueue(table,pair.Value);CaptureSyncBase(syncBase);}
                CheckRelationships(rows,false); ValidateLocalNames(effects); ValidateProjectLifecycle(rows);
                AnnotateActivity(effects);
                db.Execute("INSERT INTO local_operation_actions(command_id,operation_id,kind,effects,created_at) VALUES(?,?,?,?,?)",commandId,operation["id"],redo?"redo":"undo",Json.Serialize(effects),Now());
                db.Execute("UPDATE local_operations SET state=?,last_action=? WHERE id=?",redo?"applied":"undone",NextAction(),operation["id"]);
                response=Snapshot(); SaveReceipt(commandId,hash,response);
            });
            return response;
        }
        private object OperationsList(Dictionary<string,object> args) {
            var operations=new List<object>(); bool canUndo=false,canRedo=false;
            foreach(var operation in db.Query("SELECT * FROM local_operations WHERE undoable=1 ORDER BY last_action DESC LIMIT 100")) {
                bool redo=(string)operation["state"]=="undone",allowed=Convert.ToInt64(operation["redo_invalidated"])==0; string blocked=null;
                if(allowed) try {InverseRows(operation,redo);} catch(ArgumentException ex) {allowed=false;blocked=ex.Message;}
                else blocked="새 변경으로 재실행 기록이 종료되었습니다.";
                bool undoAllowed=allowed&&!redo,redoAllowed=allowed&&redo; canUndo|=undoAllowed;canRedo|=redoAllowed;
                operations.Add(new {id=operation["id"],label=operation["label"],createdAt=operation["created_at"],state=operation["state"],canUndo=undoAllowed,canRedo=redoAllowed,blockedReason=blocked});
            }
            return new {operations=operations,canUndo=canUndo,canRedo=canRedo};
        }
    }
}
