using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;

namespace Slate {
    internal sealed partial class Repository {
        // Names travel inside the existing immutable effect JSON. No schema or sync change.
        private void AnnotateActivity(List<Dictionary<string,object>> effects) {
            var areas=Rows("categories").ToDictionary(r=>(string)r["id"],r=>(string)r["name"]);
            var lists=Rows("sections").ToDictionary(r=>(string)r["id"],r=>(string)r["name"]);
            var oldAreas=new Dictionary<string,string>(areas); var oldLists=new Dictionary<string,string>(lists);
            foreach(var e in effects) {var old=e["before"] as Dictionary<string,object>; if(old==null)continue;
                if((string)e["entity"]=="categories")oldAreas[(string)old["id"]]=(string)old["name"];
                if((string)e["entity"]=="sections")oldLists[(string)old["id"]]=(string)old["name"];
            }
            foreach(var e in effects)e["activityContext"]=new {before=ActivityNames((string)e["entity"],e["before"] as Dictionary<string,object>,oldAreas,oldLists),after=ActivityNames((string)e["entity"],Obj(e["after"]),areas,lists)};
        }
        private static object ActivityNames(string entity,Dictionary<string,object> row,Dictionary<string,string> areas,Dictionary<string,string> lists) {
            if(row==null)return null; string area=entity=="categories"?(string)row["id"]:(string)row["categoryId"],list=entity=="sections"?(string)row["id"]:entity=="tasks"?(string)row["sectionId"]:null;
            string areaName,listName;return new {areaId=area,areaName=areas.TryGetValue(area,out areaName)?areaName:area,listId=list,listName=list!=null&&lists.TryGetValue(list,out listName)?listName:null};
        }
        private object ActivityState(string entity,Dictionary<string,object> row) {
            if(row==null)return null;
            var result=new Dictionary<string,object>();
            foreach(var key in Fields(entity).Where(k=>k!="notes"&&k!="sortKey"))result[key]=row[key];
            if(entity=="categories"){result["projectLegacy"]=IsLegacyProject(row);result["projectColor"]=ProjectColorKey(row);result["projectColorMode"]=ProjectColorMode(row);}
            if(entity=="tasks") {
                var steps=new List<object>();string notes=(string)row["notes"],marker="\n\n<!-- slate-subtasks:v1 -->\n";int at=notes.LastIndexOf(marker,StringComparison.Ordinal);
                if(at>=0)try {var items=Json.DeserializeObject(notes.Substring(at+marker.Length)) as IList;
                    if(items!=null)foreach(var item in items) {var step=Obj(item);if(!(Get(step,"id") is string)||!(Get(step,"title") is string)||!(Get(step,"completed") is bool))throw new ArgumentException();steps.Add(new {id=step["id"],title=step["title"],completed=step["completed"]});}
                }catch {steps.Clear();}
                result["subtasks"]=steps;
            }
            return result;
        }
        private object ActivityPage(Dictionary<string,object> args) {
            long anchor=Convert.ToInt64(db.Query("SELECT COALESCE(MAX(rowid),0) AS n FROM local_command_receipts")[0]["n"]),before=Int64.MaxValue;object value;
            if(args.TryGetValue("anchor",out value))anchor=ActivityNumber(value);
            if(args.TryGetValue("before",out value))before=ActivityNumber(value);
            var raw=db.Query("SELECT * FROM (SELECT r.rowid AS position,o.created_at AS at,'change' AS kind,o.label,o.effects FROM local_operations o JOIN local_command_receipts r ON r.command_id=o.command_id UNION ALL SELECT r.rowid AS position,a.created_at AS at,a.kind,o.label,a.effects FROM local_operation_actions a JOIN local_operations o ON o.id=a.operation_id JOIN local_command_receipts r ON r.command_id=a.command_id) WHERE position<=? AND position<? ORDER BY position DESC LIMIT 51",anchor,before);
            var areas=Rows("categories").ToDictionary(r=>(string)r["id"],r=>(string)r["name"]);var lists=Rows("sections").ToDictionary(r=>(string)r["id"],r=>(string)r["name"]);
            var rows=new List<object>();
            foreach(var record in raw.Take(50)) {
                var changes=new List<object>();
                foreach(var e in ((IList)Json.DeserializeObject((string)record["effects"])).Cast<object>().Select(Obj)) {
                    string entity=(string)e["entity"];var old=e["before"] as Dictionary<string,object>;var next=Obj(e["after"]);
                    string area=entity=="categories"?(string)next["id"]:(string)next["categoryId"];
                    if(ReservedCategory(area))continue;
                    var fields=Fields(entity).Where(k=>k!="id"&&k!="updatedAt"&&k!="createdAt"&&(old==null||!EqualValue(old[k],next[k]))).ToArray();
                    if(fields.Length==0)continue;
                    object context;bool exact=e.TryGetValue("activityContext",out context);
                    if(!exact)context=new {before=ActivityNames(entity,old,areas,lists),after=ActivityNames(entity,next,areas,lists)};
                    changes.Add(new {entity=entity,id=next["id"],before=ActivityState(entity,old),after=ActivityState(entity,next),fields=fields,context=context,exactNames=exact});
                }
                rows.Add(new {position=record["position"],at=record["at"],kind=record["kind"],label=record["label"],changes=changes});
            }
            return new {anchor=anchor,rows=rows,nextBefore=raw.Count>50?(object)raw[49]["position"]:null};
        }
        private static long ActivityNumber(object value) {
            if(!(value is int)&&!(value is long))throw new ArgumentException("INVALID_REQUEST: activity cursor must be an integer.");long number=Convert.ToInt64(value);if(number<0)throw new ArgumentException("INVALID_REQUEST: activity cursor must be positive.");return number;
        }
        private object ActivityExport(Dictionary<string,object> args) {
            string text=Text(args,"text",8*1024*1024,false);if(String.IsNullOrWhiteSpace(text))throw new ArgumentException("No activity text to export.");
            string folder=Path.Combine(DataDirectory,"exports");CheckPath(folder);Directory.CreateDirectory(folder);
            string path=Path.Combine(folder,"Slate-activity-"+DateTime.UtcNow.ToString("yyyyMMdd-HHmmss",CultureInfo.InvariantCulture)+"-"+Guid.NewGuid().ToString("N")+".txt");CheckPath(path);
            using(var file=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.Read))using(var writer=new StreamWriter(file,new UTF8Encoding(true)))writer.Write(text);
            return new {path=path};
        }
    }
}
