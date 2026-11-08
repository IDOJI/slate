using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Slate {
    internal static partial class SelfTest {
        private static void KeepBothTests(string outputDirectory) {
            string folder=Path.Combine(outputDirectory,"keep-both");
            string copyID="conflict_0123456789abcdef0123456789abcdef";
            using(var r=new Repository(folder)) {
                var local=TaskRow("keep-both-source","inbox",null);local["notes"]="Exact local memo\n<!-- checklist -->";local["completedAt"]=Repository.Now();local["deletedAt"]=Repository.Now();
                Mutate(r,Change("tasks",local));local=Repository.Obj(Pending(r).Last()["payload"]);
                var remote=new Dictionary<string,object>(local);remote["title"]="Remote original";remote["notes"]="Remote memo";remote["deletedAt"]=null;
                var ids=Pending(r).Select(p=>p["id"]).ToArray();
                var item=D("entity","tasks","local",local,"remote",remote,"ids",ids,"copyId",copyID);
                var args=D("conflicts",new[]{item},"parents",new object[0],"deferRemote",false);
                var wrong=new Dictionary<string,object>(local);wrong["notes"]="stale preview";var stale=new Dictionary<string,object>(item);stale["local"]=wrong;
                Reject(delegate{r.Call("sync.keepBoth",D("conflicts",new[]{stale},"parents",new object[0]));},"keep-both rejects a stale payload even with unchanged queue IDs");
                var broken=new Dictionary<string,object>(item);var missing=new Dictionary<string,object>(remote);missing["categoryId"]="missing-parent";broken["remote"]=missing;
                Reject(delegate{r.Call("sync.keepBoth",D("conflicts",new[]{broken},"parents",new object[0]));},"keep-both rolls back a failed relationship write");
                using(var raw=new Sqlite(r.DatabasePath))Assert(raw.Query("SELECT * FROM sync_preserved_conflicts").Count==0 && Pending(r).Count==1,"failed keep-both retains all pending edits and creates no archive");
                r.Call("sync.keepBoth",args);var copy=Rows(r,"tasks").First(row=>(string)row["id"]==copyID);
                Assert(FieldsForKeepBoth().All(field=>r.Json.Serialize(copy[field])==r.Json.Serialize(local[field])),"keep-both preserves exact local memo, dates, completion and trash state");
                Assert((string)Rows(r,"tasks").First(row=>(string)row["id"]=="keep-both-source")["title"]=="Remote original" && Pending(r).Count==1 && (string)Pending(r)[0]["entityId"]==copyID,"keep-both retains the server original and replaces local pending edits with one copy");
                using(var raw=new Sqlite(r.DatabasePath)) {var archive=raw.Query("SELECT local_payload,remote_payload FROM sync_preserved_conflicts")[0];Assert(r.Json.Serialize(r.Json.DeserializeObject((string)archive["local_payload"]))==r.Json.Serialize(local) && r.Json.Serialize(r.Json.DeserializeObject((string)archive["remote_payload"]))==r.Json.Serialize(remote),"keep-both archives complete original versions before retiring their queue entries");}
                Reject(delegate{r.Call("sync.keepBoth",args);},"keep-both retry does not duplicate a committed copy");
            }
            using(var r=new Repository(folder))using(var raw=new Sqlite(r.DatabasePath))Assert(Pending(r).Count==1 && raw.Query("SELECT * FROM sync_preserved_conflicts").Count==1,"keep-both archive and copy survive restart");
        }
        private static string[] FieldsForKeepBoth() {return new[]{"notes","sortKey","categoryId","sectionId","scheduledDate","scheduledStartMinute","scheduledEndMinute","deadlineDate","ddayEnabled","completedAt","deletedAt","createdAt","updatedAt"};}
    }
}
