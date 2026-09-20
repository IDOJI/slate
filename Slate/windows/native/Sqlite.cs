using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace Slate {
    // Windows ships the SQLite engine; every value crosses this boundary as a bound parameter.
    internal sealed class Sqlite : IDisposable {
        private IntPtr db;
        private static readonly IntPtr Transient = new IntPtr(-1);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_open_v2(byte[] name, out IntPtr db, int flags, IntPtr vfs);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_close_v2(IntPtr db);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_busy_timeout(IntPtr db, int ms);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr sqlite3_errmsg(IntPtr db);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_prepare_v2(IntPtr db, byte[] sql, int bytes, out IntPtr stmt, IntPtr tail);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_text(IntPtr stmt, int index, byte[] value, int length, IntPtr destroy);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_null(IntPtr stmt, int index);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_int64(IntPtr stmt, int index, long value);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_step(IntPtr stmt);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_finalize(IntPtr stmt);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_column_count(IntPtr stmt);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr sqlite3_column_name(IntPtr stmt, int column);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_column_type(IntPtr stmt, int column);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr sqlite3_column_text(IntPtr stmt, int column);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_column_bytes(IntPtr stmt, int column);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern long sqlite3_column_int64(IntPtr stmt, int column);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr sqlite3_backup_init(IntPtr target, byte[] targetName, IntPtr source, byte[] sourceName);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_backup_step(IntPtr backup, int pages);
        [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_backup_finish(IntPtr backup);

        private static byte[] Utf8(string s) { return Encoding.UTF8.GetBytes(s + "\0"); }
        private static string ReadUtf8(IntPtr ptr, int count) { if(ptr == IntPtr.Zero) return null; byte[] bytes = new byte[count]; Marshal.Copy(ptr, bytes, 0, count); return Encoding.UTF8.GetString(bytes); }
        private string Error() { IntPtr p = sqlite3_errmsg(db); int n=0; while(Marshal.ReadByte(p,n)!=0) n++; return ReadUtf8(p,n); }
        internal Sqlite(string path) {
            if(sqlite3_open_v2(Utf8(path), out db, 2 | 4 | 0x10000, IntPtr.Zero) != 0) { string error=Error(); Dispose(); throw new IOException("SQLite 열기 실패: " + error); }
            sqlite3_busy_timeout(db, 5000);
            Query("PRAGMA journal_mode=WAL");
            Execute("PRAGMA foreign_keys=ON");
            Execute("PRAGMA synchronous=FULL");
        }
        private IntPtr Prepare(string sql, object[] values) {
            IntPtr stmt; byte[] command=Utf8(sql);
            if(sqlite3_prepare_v2(db,command,command.Length,out stmt,IntPtr.Zero)!=0) throw new IOException("SQLite 준비 실패: " + Error());
            try { for(int i=0;i<values.Length;i++) { object v=values[i]; int rc;
                if(v==null) rc=sqlite3_bind_null(stmt,i+1);
                else if(v is int || v is long || v is bool) rc=sqlite3_bind_int64(stmt,i+1,Convert.ToInt64(v));
                else { byte[] bytes=Utf8(Convert.ToString(v)); rc=sqlite3_bind_text(stmt,i+1,bytes,bytes.Length-1,Transient); }
                if(rc!=0) throw new IOException("SQLite 매개변수 실패: " + Error());
            } return stmt; } catch { sqlite3_finalize(stmt); throw; }
        }
        internal List<Dictionary<string,object>> Query(string sql, params object[] values) {
            var rows=new List<Dictionary<string,object>>(); IntPtr stmt=Prepare(sql,values);
            try { int rc; while((rc=sqlite3_step(stmt))==100) { var row=new Dictionary<string,object>();
                for(int i=0;i<sqlite3_column_count(stmt);i++) { string name=Marshal.PtrToStringAnsi(sqlite3_column_name(stmt,i)); int type=sqlite3_column_type(stmt,i);
                    row[name]=type==5 ? null : type==1 ? (object)sqlite3_column_int64(stmt,i) : ReadUtf8(sqlite3_column_text(stmt,i),sqlite3_column_bytes(stmt,i)); }
                rows.Add(row);
            } if(rc!=101) throw new IOException("SQLite 실행 실패: " + Error()); return rows; } finally { sqlite3_finalize(stmt); }
        }
        internal void Execute(string sql, params object[] values) { Query(sql,values); }
        internal void Transaction(Action action) { Execute("BEGIN IMMEDIATE"); try { action(); Execute("COMMIT"); } catch { Execute("ROLLBACK"); throw; } }
        internal void BackupTo(string path) {
            if(File.Exists(path)) throw new IOException("백업 파일이 이미 존재합니다.");
            using(var target=new Sqlite(path)) {
                IntPtr backup=sqlite3_backup_init(target.db,Utf8("main"),db,Utf8("main"));
                if(backup==IntPtr.Zero) throw new IOException("백업 시작 실패: " + target.Error());
                int rc; try { rc=sqlite3_backup_step(backup,-1); } finally { sqlite3_backup_finish(backup); }
                if(rc!=101) throw new IOException("백업이 완료되지 않았습니다. SQLite 코드 " + rc);
            }
        }
        public void Dispose() { if(db!=IntPtr.Zero) { sqlite3_close_v2(db); db=IntPtr.Zero; } }
    }
}
