using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;

namespace Slate {
    internal static class SyncOffline {
        private static Dictionary<string,object> D(params object[] pairs) { var result=new Dictionary<string,object>();for(int i=0;i<pairs.Length;i+=2)result[(string)pairs[i]]=pairs[i+1];return result; }
        private static void Check(bool passed,string message) { if(!passed)throw new Exception(message); }
        private static IList Pending(Repository repo) { return (IList)repo.Call("sync.pending",D()); }
        private static Dictionary<string,object> First(Repository repo) { return Repository.Obj(Pending(repo)[0]); }
        private static void Save(Repository repo,Dictionary<string,object> row) { repo.Call("mutation",D("changes",new object[]{D("entity","tasks","value",row)})); }
        public static int Main(string[] args) {
            try {
                string root=Path.Combine(args[0],"synthetic-db");Repository.CheckPath(root);
                var row=D("id","sync-test","categoryId","inbox","sectionId",null,"title","original","notes","memo","sortKey","a0","scheduledDate",null,"scheduledStartMinute",null,"scheduledEndMinute",null,"deadlineDate",null,"ddayEnabled",false,"completedAt",null,"deletedAt",null,"createdAt",Repository.Now(),"updatedAt",Repository.Now());
                object nextId;Dictionary<string,object> remote,candidate,choice;
                using(var repo=new Repository(root)) {
                    Save(repo,row);var first=First(repo);Check((bool)first["baseKnown"]&&first["base"]==null,"new-row baseline");repo.Call("sync.ack",D("ids",new object[]{first["id"]}));
                    row["title"]="local";Save(repo,row);var pending=First(repo);Check((string)Repository.Obj(pending["base"])["title"]=="original","edit baseline");
                    remote=new Dictionary<string,object>(row);remote["title"]="remote";remote["notes"]="remote memo";candidate=new Dictionary<string,object>(remote);candidate["title"]="local";
                    choice=D("entity","tasks","entityId","sync-test","ids",new object[]{pending["id"]},"remote",remote,"candidate",candidate,"choice","local");repo.Call("sync.resolve",choice);var rebased=First(repo);nextId=rebased["id"];
                    Check(!nextId.Equals(pending["id"])&&(string)Repository.Obj(rebased["base"])["title"]=="remote"&&(string)Repository.Obj(rebased["payload"])["notes"]=="remote memo","new identity and preserved remote memo");
                    bool rejected=false;try{repo.Call("sync.resolve",choice);}catch(ArgumentException){rejected=true;}Check(rejected,"stale choice rejected");
                    repo.Call("sync.cache.set",D("key","cursor","value","9007199254740993"));
                }
                using(var repo=new Repository(root)) {
                    Check((string)repo.Call("sync.cache.get",D("key","cursor"))=="9007199254740993","cursor restart precision");
                    choice["ids"]=new object[]{nextId};choice["choice"]="remote";repo.Call("sync.resolve",choice);Check(Pending(repo).Count==0,"remote choice acknowledgment");Check((string)repo.Call("sync.cache.get",D("key","cursor"))=="0","replay skipped rows");
                }
                Console.WriteLine("PASS Windows sync baseline, conflict resolution, stale choice and restart checks (synthetic SQLite only)");return 0;
            }catch(Exception e){Console.Error.WriteLine(e);return 1;}
        }
    }
}
