using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;

namespace Slate {
    internal sealed partial class Repository {
        private const string PriorityMarker="\n\n<!-- slate-priority:v1 -->\n";
        private const string TagsMarker="\n\n<!-- slate-tags:v1 -->\n";
        private const string SubtasksMarker="\n\n<!-- slate-subtasks:v1 -->\n";
        private sealed class PriorityNote {
            internal string Raw;
            internal int PrefixEnd,PriorityStart=-1;
            internal Dictionary<string,object> Flags;
        }
        private static Dictionary<string,object> PriorityFlags(object value) {
            var flags=Obj(value);
            if(flags.Count!=2 || !flags.ContainsKey("important") || !flags.ContainsKey("urgent") || (flags["important"]!=null && !(flags["important"] is bool)) || (flags["urgent"]!=null && !(flags["urgent"] is bool))) throw new ArgumentException("INVALID_PRIORITY: 중요도와 긴급도는 true, false 또는 null이어야 합니다.");
            return flags;
        }
        private static bool EqualPriority(Dictionary<string,object> a,Dictionary<string,object> b) {return EqualValue(a["important"],b["important"]) && EqualValue(a["urgent"],b["urgent"]);}
        private object TryPriorityJson(string raw) {try {return Json.DeserializeObject(raw);}catch(ArgumentException){return null;}catch(InvalidOperationException){return null;}}
        private PriorityNote ParsePriorityNote(string raw) {
            var note=new PriorityNote{Raw=raw,PrefixEnd=raw.Length,Flags=new Dictionary<string,object>{{"important",null},{"urgent",null}}};
            // Locate only validated suffixes. No memo/tag/checklist serialization occurs here.
            int subtasks=raw.LastIndexOf(SubtasksMarker,StringComparison.Ordinal);
            if(subtasks>=0) {
                var items=TryPriorityJson(raw.Substring(subtasks+SubtasksMarker.Length)) as IList;
                var ids=new HashSet<string>(StringComparer.Ordinal);
                if(items==null || items.Cast<object>().Any(delegate(object item){var child=item as Dictionary<string,object>;return child==null || !child.ContainsKey("id") || !(child["id"] is string) || !ids.Add((string)child["id"]) || !child.ContainsKey("title") || !(child["title"] is string) || !child.ContainsKey("completed") || !(child["completed"] is bool);})) throw new ArgumentException("UNDO_CONFLICT: 하위 할 일의 저장 형식을 확인해야 합니다. 최신 내용을 다시 열어 주세요.");
                note.PrefixEnd=subtasks;
            }
            var tags=new List<string>();
            int tagStart=raw.Substring(0,note.PrefixEnd).LastIndexOf(TagsMarker,StringComparison.Ordinal);
            if(tagStart>=0) {
                var tagValues=TryPriorityJson(raw.Substring(tagStart+TagsMarker.Length,note.PrefixEnd-tagStart-TagsMarker.Length)) as IList;
                if(tagValues==null || tagValues.Cast<object>().Any(delegate(object item){return !(item is string);})) throw new ArgumentException("UNDO_CONFLICT: 태그의 저장 형식을 확인해야 합니다. 최신 내용을 다시 열어 주세요.");
                tags=tagValues.Cast<string>().ToList();note.PrefixEnd=tagStart;
            }
            int priority=raw.Substring(0,note.PrefixEnd).LastIndexOf(PriorityMarker,StringComparison.Ordinal);
            if(priority>=0) {
                var candidate=TryPriorityJson(raw.Substring(priority+PriorityMarker.Length,note.PrefixEnd-priority-PriorityMarker.Length)) as Dictionary<string,object>;
                if(candidate!=null) try {note.Flags=PriorityFlags(candidate);note.PriorityStart=priority;return note;} catch(ArgumentException) {}
            }
            foreach(string tag in tags) {
                if(String.Equals(tag,"급O중O",StringComparison.OrdinalIgnoreCase)){note.Flags=new Dictionary<string,object>{{"important",true},{"urgent",true}};break;}
                if(String.Equals(tag,"급X중O",StringComparison.OrdinalIgnoreCase)){note.Flags=new Dictionary<string,object>{{"important",true},{"urgent",false}};break;}
                if(String.Equals(tag,"급O중X",StringComparison.OrdinalIgnoreCase)){note.Flags=new Dictionary<string,object>{{"important",false},{"urgent",true}};break;}
                if(String.Equals(tag,"급X중X",StringComparison.OrdinalIgnoreCase)){note.Flags=new Dictionary<string,object>{{"important",false},{"urgent",false}};break;}
            }
            return note;
        }
        private string InversePriorityNotes(string current,string expected,string target) {
            var live=ParsePriorityNote(current);var previous=ParsePriorityNote(expected);var destination=ParsePriorityNote(target);
            if(!EqualPriority(live.Flags,previous.Flags)) throw new ArgumentException("UNDO_CONFLICT: 이후 중요도 또는 긴급도가 변경되었습니다. 최신 분류를 확인하세요.");
            string replacement=destination.PriorityStart>=0?target.Substring(destination.PriorityStart,destination.PrefixEnd-destination.PriorityStart):PriorityMarker+Json.Serialize(destination.Flags);
            // An explicit null/null marker overrides any legacy priority tags currently
            // present. Tags are retained byte-for-byte rather than removed/reintroduced.
            return current.Substring(0,live.PriorityStart<0?live.PrefixEnd:live.PriorityStart)+replacement+current.Substring(live.PrefixEnd);
        }
        private List<Dictionary<string,object>> FindPriorityOperation(Dictionary<string,object> args) {
            Id(args,"taskId",false); string taskId=(string)args["taskId"];
            var requestedBefore=PriorityFlags(Get(args,"before"));var requestedAfter=PriorityFlags(Get(args,"after"));
            var current=ReadRow("tasks",taskId);
            if(current==null || current["deletedAt"]!=null || current["completedAt"]!=null) throw new ArgumentException("UNDO_CONFLICT: 이 할 일은 완료되었거나 사용할 수 없습니다.");
            foreach(var operation in db.Query("SELECT * FROM local_operations WHERE state='applied' AND undoable=1 AND redo_invalidated=0 AND label='우선순위 변경' ORDER BY last_action DESC")) {
                var effect=OperationEffects(operation).FirstOrDefault(delegate(Dictionary<string,object> e){return (string)e["entity"]=="tasks" && EqualValue(e["id"],taskId);});
                if(effect==null) continue;
                var before=effect["before"] as Dictionary<string,object>;var after=Obj(effect["after"]);
                if(before==null || !EqualPriority(ParsePriorityNote((string)before["notes"]).Flags,requestedBefore) || !EqualPriority(ParsePriorityNote((string)after["notes"]).Flags,requestedAfter)) throw new ArgumentException("UNDO_CONFLICT: 이후 분류 기록이 변경되었습니다. 최신 내용을 확인하세요.");
                return new List<Dictionary<string,object>>{operation};
            }
            throw new ArgumentException("UNDO_UNAVAILABLE: 실행 취소할 분류 기록이 없습니다.");
        }
    }
}
