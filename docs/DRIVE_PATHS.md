# Windows drive paths

Since Windows 0.6.141, Slate supports ordinary folders on C: and D: for the executable, database, WebView profile, backups, and activity exports. The build, package, snapshot, and optional OAuth JSON tools follow the same policy. Other drives, UNC paths, and links that bypass these limits are rejected.

Close Slate before moving it. Copy or move the program and its adjacent `Slate-data` folder together. Keep the old copy and update any shortcut to point to the executable in the new location. The move preserves the Sync v3 schema and Windows account-bound encryption.

The 0.6.141 validation passed 174 native checks on each drive and eight UI scenarios with isolated D: data. The installed executable was also started using a synthetic profile. The real database, WAL, and SHM hashes matched before and after replacement.
