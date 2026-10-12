using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace Slate {
    internal sealed partial class Repository {
        private void InitializeSyncStore() {
            db.Execute("CREATE TABLE IF NOT EXISTS sync_bases (outbox_id INTEGER PRIMARY KEY REFERENCES sync_outbox(id), payload TEXT)");
            db.Execute("CREATE TABLE IF NOT EXISTS sync_cache (key TEXT PRIMARY KEY,value TEXT NOT NULL)");
        }
        private Dictionary<string,object> SyncRow(string entity,object id) {
            if(!Tables.Contains(entity)) throw new ArgumentException("잘못된 동기화 항목입니다.");
            string cols=String.Join(",",Fields(entity).Select(delegate(string f) { return DbName(f)+" AS "+f; }).ToArray());
            var row=db.Query("SELECT "+cols+" FROM "+entity+" WHERE id=?",id).FirstOrDefault();
            if(row!=null && entity=="tasks") row["ddayEnabled"]=Convert.ToInt64(row["ddayEnabled"])==1;
            return row;
        }
        private void CaptureSyncBase(Dictionary<string,object> value) { db.Execute("INSERT INTO sync_bases(outbox_id,payload) VALUES(last_insert_rowid(),?)",value==null?null:Json.Serialize(value)); }
        private object SyncCache(Dictionary<string,object> args,bool write) {
            string key=Text(args,"key",20,false);
            if(key!="cursor" && key!="conflicts") throw new ArgumentException("잘못된 동기화 저장 키입니다.");
            if(write) {
                string value=Text(args,"value",16000000,false);
                if(key=="cursor" && !Regex.IsMatch(value,"^[0-9]{1,19}$")) throw new ArgumentException("잘못된 동기화 위치입니다.");
                db.Execute("INSERT INTO sync_cache(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",key,value);return true;
            }
            var rows=db.Query("SELECT value FROM sync_cache WHERE key=?",key);return rows.Count==0?null:rows[0]["value"];
        }
        private object ResolveSync(Dictionary<string,object> args) {
            string entity=Text(args,"entity",20,false),identity=Text(args,"entityId",128,false),choice=Text(args,"choice",20,false);
            IList ids=Get(args,"ids") as IList;
            var remote=Obj(Get(args,"remote"));var candidate=Obj(Get(args,"candidate"));
            if(ids==null || ids.Count==0 || (choice!="local" && choice!="remote")) throw new ArgumentException("잘못된 충돌 해결 요청입니다.");
            Validate(entity,remote);Validate(entity,candidate);
            if((string)remote["id"]!=identity || (string)candidate["id"]!=identity) throw new ArgumentException("충돌 항목이 일치하지 않습니다.");
            db.Transaction(delegate {
                var pending=db.Query("SELECT id FROM sync_outbox WHERE entity=? AND entity_id=? AND acknowledged_at IS NULL ORDER BY id",entity,identity);
                if(!pending.Select(row=>Convert.ToInt64(row["id"])).SequenceEqual(ids.Cast<object>().Select(Convert.ToInt64))) throw new ArgumentException("그동안 항목이 변경되었습니다. 다시 동기화한 뒤 선택하세요.");
                var value=choice=="local"?candidate:remote;Upsert(entity,value);
                foreach(object id in ids) db.Execute("UPDATE sync_outbox SET acknowledged_at=? WHERE id=?",Now(),id);
                if(choice=="local") { db.Execute("INSERT INTO sync_outbox(entity,entity_id,payload,created_at) VALUES(?,?,?,?)",entity,identity,Json.Serialize(value),Now());CaptureSyncBase(remote); }
                CheckRelationships(new List<KeyValuePair<string,Dictionary<string,object>>> {new KeyValuePair<string,Dictionary<string,object>>(entity,value)},true);
                // Replay rows skipped while pending, including edits after the preview.
                db.Execute("INSERT INTO sync_cache(key,value) VALUES('cursor','0') ON CONFLICT(key) DO UPDATE SET value='0'");
            });return true;
        }
    }
}
