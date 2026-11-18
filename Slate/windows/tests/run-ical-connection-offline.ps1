$ErrorActionPreference='Stop'
$slateRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if($slateRoot -notmatch '^[CD]:\\'){throw 'C: or D: only'}
$slateRun=Join-Path $PSScriptRoot ('native/ical-connection-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+[Guid]::NewGuid().ToString('N').Substring(0,8))
[void][IO.Directory]::CreateDirectory($slateRun)
$slateFiles=@((Get-ChildItem -LiteralPath (Join-Path $slateRoot 'native') -Filter 'Repository*.cs').FullName)
$slateFiles+=@('KeepBoth.cs','UnicodeNames.cs','Sqlite.cs','GoogleCalendar.cs','GoogleCalendarWrites.cs','GoogleTokenStore.cs','GoogleConnection.cs','GoogleCalendarSharing.cs','IcalCalendar.cs') | ForEach-Object {Join-Path $slateRoot ('native/'+$_)}
if(Test-Path -LiteralPath (Join-Path $slateRoot 'native/SyncStore.cs')){$slateFiles+=(Join-Path $slateRoot 'native/SyncStore.cs')}
$slateTestExe=Join-Path $slateRun 'IcalOffline.exe'
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /target:exe /platform:x64 /utf8output /langversion:5 "/out:$slateTestExe" /reference:System.dll /reference:System.Core.dll /reference:System.Security.dll /reference:System.Web.Extensions.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll $slateFiles (Join-Path $PSScriptRoot 'IcalConnectionOffline.cs')
if($LASTEXITCODE -ne 0){throw 'Compile failed'}
& $slateTestExe $slateRun
if($LASTEXITCODE -ne 0){throw "Offline checks failed: $slateRun"}
Write-Output "Report: $slateRun"
