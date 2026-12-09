// Isolated fixture shared by the Windows .NET Framework runner and the portable
// adapter. The keep-both and SQLite methods execute unchanged; the portable runner
// explicitly adapts only paths, JSON shape and native-library loading.
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
namespace Slate {
    internal static partial class SelfTest {
        private static int checks;
        private static Dictionary<string,object> D(params object[] pairs) {var d=new Dictionary<string,object>();for(int i=0;i<pairs.Length;i+=2)d[(string)pairs[i]]=pairs[i+1];return d;}
        private static Dictionary<string,object> TaskRow(string id,string category,string section) {string now=Repository.Now();return D("id",id,"categoryId",category,"sectionId",section,"title","Synthetic local task","notes","Exact local memo\n<!-- checklist -->","sortKey","a0","scheduledDate","2026-11-08","scheduledStartMinute",600,"scheduledEndMinute",660,"deadlineDate","2026-11-09","ddayEnabled",true,"completedAt",null,"deletedAt",null,"createdAt",now,"updatedAt",now);}
        private static object Mutate(Repository r,params Dictionary<string,object>[] changes) {return r.Call("mutation",D("changes",changes));}
        private static Dictionary<string,object> Change(string entity,Dictionary<string,object> row) {return D("entity",entity,"value",row);}
        private static List<Dictionary<string,object>> Rows(Repository r,string entity) {var data=Repository.Obj(r.Json.DeserializeObject(r.Json.Serialize(r.Call("snapshot",D()))));return ((IList)data[entity]).Cast<object>().Select(Repository.Obj).ToList();}
        private static List<Dictionary<string,object>> Pending(Repository r) {return ((IList)r.Json.DeserializeObject(r.Json.Serialize(r.Call("sync.pending",D())))).Cast<object>().Select(Repository.Obj).ToList();}
        private static void Assert(bool passed,string name) {if(!passed)throw new Exception("FAILED: "+name);checks++;}
        private static void Reject(Action action,string name) {bool rejected=false;try{action();}catch(ArgumentException){rejected=true;}catch(IOException){rejected=true;}Assert(rejected,name);}
        internal static int RunKeepBoth(string root) {
            Directory.CreateDirectory(root);KeepBothTests(root);
            string migration=Path.Combine(root,"upgrade");
            using(var r=new Repository(migration)) {Mutate(r,Change("tasks",TaskRow("upgrade-task","inbox",null)));using(var raw=new Sqlite(r.DatabasePath))raw.Execute("DROP TABLE sync_preserved_conflicts");}
            // The dropped table was empty and belongs only to this unique fixture;
            // it simulates a pre-policy v3 database with its existing command journal.
            string backup;
            using(var r=new Repository(migration)) {
                var files=Directory.GetFiles(Path.Combine(migration,"backups"),"*.db");Assert(files.Length==1,"v3 upgrade creates one recovery backup");backup=files[0];
                Assert(Pending(r).Count==1 && Rows(r,"tasks").Count==1,"upgrade retains tasks and immutable pending history");
                var metadata=Repository.Obj(r.Json.DeserializeObject(r.Json.Serialize(r.Call("metadata",D()))));int protocol=Repository.Version.StartsWith("0.6.",StringComparison.Ordinal)?3:4;Assert(Convert.ToInt32(metadata["syncProtocol"])==protocol && Convert.ToInt32(metadata["keepBoth"])==1 && (string)metadata["conflictPolicy"]=="keep-both","host retains its deployed/staged protocol with keep-both policy");
                using(var raw=new Sqlite(r.DatabasePath))Assert(raw.Query("SELECT name FROM sqlite_master WHERE name IN ('sync_cache','sync_bases')").Count==(protocol==3?0:2),"v3 release creates no v4 stores; staged hosts retain theirs");
            }
            using(var old=new Sqlite(backup))Assert(old.Query("SELECT name FROM sqlite_master WHERE name='sync_preserved_conflicts'").Count==0 && old.Query("SELECT id FROM sync_outbox WHERE acknowledged_at IS NULL").Count==1,"pre-upgrade backup retains the original queue and schema");
            using(var r=new Repository(migration))Assert(Directory.GetFiles(Path.Combine(migration,"backups"),"*.db").Length==1,"restart preserves the first backup without creating another");
            Console.WriteLine("PASS keep-both C#/SQLite checks: "+checks+" (synthetic data only)");return 0;
        }
    }
    internal static class KeepBothOffline {
        public static int Main(string[] args) {
            try {if(args.Length!=1)return 64;string root=Path.Combine(args[0],"keep-both-"+Guid.NewGuid().ToString("N"));return SelfTest.RunKeepBoth(root);}
            catch(Exception e){Console.Error.WriteLine(e);return 1;}
        }
    }
}
