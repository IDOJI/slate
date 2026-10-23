using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace Slate {
    internal sealed partial class Repository {
        private static Match ProjectColorMatch(Dictionary<string,object> row) {
            string key=(string)row["sortKey"];
            if(IsLegacyProject(row))key=key.Substring(key.IndexOf('|')+1);
            return Regex.Match(key,@"^~project-(auto-)?color-v1:(blue|indigo|teal|green|gold|orange|rose|slate)\|(.+)$");
        }
        private static string ProjectColorKey(Dictionary<string,object> row) {var match=ProjectColorMatch(row);return match.Success?match.Groups[2].Value:null;}
        private static string ProjectColorMode(Dictionary<string,object> row) {var match=ProjectColorMatch(row);return match.Success?(match.Groups[1].Success?"auto":"manual"):null;}
        private static bool IsLegacyProject(Dictionary<string,object> row) {
            if(row==null)return false;
            var match=Regex.Match((string)row["sortKey"],@"^~project-legacy-v1:(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)\|(.+)$");DateTimeOffset at;
            return match.Success&&DateTimeOffset.TryParseExact(match.Groups[1].Value,"yyyy-MM-dd'T'HH:mm:ss.fff'Z'",CultureInfo.InvariantCulture,DateTimeStyles.AssumeUniversal,out at);
        }
        private void ValidateProjectLifecycle(IEnumerable<KeyValuePair<string,Dictionary<string,object>>> changes) {
            var archived=new HashSet<string>(Rows("categories").Where(row=>row["deletedAt"]==null&&IsLegacyProject(row)).Select(row=>(string)row["id"]));
            foreach(var change in changes) {
                var row=change.Value;
                if(change.Key=="categories"&&IsLegacyProject(row)) {
                    string id=(string)row["id"];
                    if(id=="inbox"||ReservedCategory(id))throw new ArgumentException("수집함은 레거시로 전환할 수 없습니다.");
                    if(row["deletedAt"]==null&&Convert.ToInt64(db.Query("SELECT count(*) AS n FROM tasks WHERE category_id=? AND deleted_at IS NULL AND completed_at IS NULL",id)[0]["n"])>0)throw new ArgumentException("아직 완료하지 않은 할 일이 있습니다. 모두 완료한 뒤 레거시로 전환하세요.");
                }
                if(change.Key!="categories"&&archived.Contains((string)row["categoryId"]))throw new ArgumentException("레거시 프로젝트는 복원한 뒤 수정할 수 있습니다.");
            }
        }
    }
}
