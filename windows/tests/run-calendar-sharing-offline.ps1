$ErrorActionPreference='Stop'
$slateRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if($slateRoot -notmatch '^[CD]:\\'){throw 'C: or D: only'}
$slateRun=Join-Path $PSScriptRoot ('native/calendar-sharing-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+[Guid]::NewGuid().ToString('N').Substring(0,8))
[void][IO.Directory]::CreateDirectory($slateRun)
$slateFiles=@((Get-ChildItem -LiteralPath (Join-Path $slateRoot 'native') -Filter 'Repository*.cs').FullName)
$slateFiles+=@('KeepBoth.cs','UnicodeNames.cs','Sqlite.cs','IcalCalendar.cs','GoogleCalendarSharing.cs') | ForEach-Object {Join-Path $slateRoot ('native/'+$_)}
$slateExe=Join-Path $slateRun 'CalendarSharingOffline.exe'
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /target:exe /platform:x64 /utf8output /langversion:5 "/out:$slateExe" /reference:System.dll /reference:System.Core.dll /reference:System.Security.dll /reference:System.Web.Extensions.dll $slateFiles (Join-Path $PSScriptRoot 'CalendarSharingOffline.cs')
if($LASTEXITCODE -ne 0){throw 'Compile failed'}
& $slateExe $slateRun
if($LASTEXITCODE -ne 0){throw "Native sharing checks failed: $slateRun"}
Write-Output "Report: $slateRun"
