using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace Slate {
    internal sealed partial class Repository {
        private void InitializeKeepBothStore() {
            db.Execute("CREATE TABLE IF NOT EXISTS sync_preserved_conflicts (copy_id TEXT PRIMARY KEY,entity TEXT NOT NULL,entity_id TEXT NOT NULL,local_payload TEXT NOT NULL,remote_payload TEXT NOT NULL,outbox_ids TEXT NOT NULL,preserved_at TEXT NOT NULL)");
        }
        private object KeepBoth(Dictionary<string,object> args) {
            var items=(Get(args,"conflicts") as IList);var parents=(Get(args,"parents") as IList);
            if(items==null || items.Count==0 || items.Count>5000 || parents==null || parents.Count>10000) throw new ArgumentException("잘못된 양쪽 보존 요청입니다.");
            bool deferred=Get(args,"deferRemote") is bool && (bool)Get(args,"deferRemote");
            var identities=new HashSet<string>();var copyIDs=new HashSet<string>();var copies=new Dictionary<string,string>();
            var batch=items.Cast<object>().Select(Obj).ToList();
            foreach(var item in batch) {
                string entity=Text(item,"entity",20,false),copyID=Text(item,"copyId",128,false);
                var local=Obj(Get(item,"local"));var remote=Obj(Get(item,"remote"));Validate(entity,local);Validate(entity,remote);
                string key=entity+":"+local["id"];
                if(!Equals(local["id"],remote["id"]) || !Regex.IsMatch(copyID,"^conflict_[a-f0-9]{32}$") || !identities.Add(key) || !copyIDs.Add(copyID)) throw new ArgumentException("충돌 식별자가 올바르지 않습니다.");
                copies[key]=copyID;
            }
            var changes=new List<KeyValuePair<string,Dictionary<string,object>>>();
            db.Transaction(delegate {
                var pending=(List<Dictionary<string,object>>)Pending();
                foreach(var item in batch) {
                    string entity=(string)item["entity"];var local=Obj(item["local"]);var ids=Get(item,"ids") as IList;
                    var matching=pending.Where(p=>(string)p["entity"]==entity && Equals(p["entityId"],local["id"])).ToList();
                    if(ids==null || ids.Count==0 || !matching.Select(p=>Convert.ToInt64(p["id"])).SequenceEqual(ids.Cast<object>().Select(Convert.ToInt64)) || !Fields(entity).All(f=>Json.Serialize(Obj(matching.Last()["payload"])[f])==Json.Serialize(local[f]))) throw new ArgumentException("그동안 항목이 변경되었습니다. 다음 동기화에서 양쪽을 다시 보존합니다.");
                    if(db.Query("SELECT id FROM "+entity+" WHERE id=?",item["copyId"]).Count>0 || db.Query("SELECT copy_id FROM sync_preserved_conflicts WHERE copy_id=?",item["copyId"]).Count>0) throw new ArgumentException("이미 존재하는 충돌 사본입니다.");
                }
                var parentRows=parents.Cast<object>().Select(Obj).ToList();
                foreach(var parent in parentRows) {string entity=(string)parent["entity"];if(entity!="categories" && entity!="sections") throw new ArgumentException("잘못된 상위 항목입니다.");Validate(entity,Obj(parent["value"]));}
                string now=Now();
                foreach(var item in batch) {
                    var local=Obj(item["local"]);
                    db.Execute("INSERT INTO sync_preserved_conflicts(copy_id,entity,entity_id,local_payload,remote_payload,outbox_ids,preserved_at) VALUES(?,?,?,?,?,?,?)",item["copyId"],item["entity"],local["id"],Json.Serialize(local),Json.Serialize(item["remote"]),Json.Serialize(item["ids"]),now);
                    foreach(object id in (IList)item["ids"])db.Execute("UPDATE sync_outbox SET acknowledged_at=? WHERE id=?",now,id);
                }
                foreach(string entity in Tables) {
                    foreach(var parent in parentRows.Where(p=>(string)p["entity"]==entity)) {
                        var value=Obj(parent["value"]);
                        if(db.Query("SELECT id FROM sync_outbox WHERE entity=? AND entity_id=? AND acknowledged_at IS NULL LIMIT 1",entity,value["id"]).Count==0){Upsert(entity,value);changes.Add(new KeyValuePair<string,Dictionary<string,object>>(entity,value));}
                    }
                    foreach(var item in batch.Where(p=>(string)p["entity"]==entity)) {
                        if(!deferred){var remote=Obj(item["remote"]);Upsert(entity,remote);changes.Add(new KeyValuePair<string,Dictionary<string,object>>(entity,remote));}
                        var copy=new Dictionary<string,object>(Obj(item["local"]));copy["id"]=item["copyId"];
                        string label=entity=="tasks"?"title":"name",suffix=" (충돌 사본)",title=(string)copy[label];int limit=entity=="tasks"?1000:300;
                        if(title.Length+suffix.Length>limit){int length=limit-suffix.Length;if(length>0 && Char.IsHighSurrogate(title[length-1]))length--;title=title.Substring(0,length);}copy[label]=title+suffix;
                        foreach(string field in new[]{"categoryId","sectionId"})if(copy.ContainsKey(field) && copy[field]!=null){string key=(field=="categoryId"?"categories:":"sections:")+copy[field];if(copies.ContainsKey(key))copy[field]=copies[key];}
                        Validate(entity,copy);Upsert(entity,copy);changes.Add(new KeyValuePair<string,Dictionary<string,object>>(entity,copy));
                        db.Execute("INSERT INTO sync_outbox(entity,entity_id,payload,created_at) VALUES(?,?,?,?)",entity,copy["id"],Json.Serialize(copy),now);if(db.Query("SELECT name FROM sqlite_master WHERE type='table' AND name='sync_bases'").Count>0)db.Execute("INSERT INTO sync_bases(outbox_id,payload) VALUES(last_insert_rowid(),NULL)");
                    }
                }
                CheckRelationships(changes,true);
                if(deferred)db.Execute("INSERT INTO sync_cache(key,value) VALUES('cursor','0') ON CONFLICT(key) DO UPDATE SET value='0'");
            });return true;
        }
    }
}
