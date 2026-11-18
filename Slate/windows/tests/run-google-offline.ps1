$ErrorActionPreference='Stop'
$slateRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if($slateRoot -notmatch '^[CD]:\\'){throw 'C: or D: only'}
$slateRun=Join-Path $PSScriptRoot ('native/google-readonly-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+[Guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $slateRun | Out-Null
$slateTestExe=Join-Path $slateRun 'GoogleOffline.exe'
$slateStorageSources=@((Get-ChildItem -LiteralPath (Join-Path $slateRoot 'native') -Filter 'Repository*.cs').FullName)
foreach($slateSource in @('KeepBoth.cs','UnicodeNames.cs')){$slateStorageSources+=(Join-Path $slateRoot "native/$slateSource")}
if(Test-Path -LiteralPath (Join-Path $slateRoot 'native/SyncStore.cs')){$slateStorageSources+=(Join-Path $slateRoot 'native/SyncStore.cs')}
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /target:exe /platform:x64 /utf8output /langversion:5 "/out:$slateTestExe" /reference:System.dll /reference:System.Core.dll /reference:System.Security.dll /reference:System.Web.Extensions.dll @slateStorageSources (Join-Path $slateRoot 'native/Sqlite.cs') (Join-Path $slateRoot 'native/GoogleCalendar.cs') (Join-Path $slateRoot 'native/GoogleCalendarWrites.cs') (Join-Path $slateRoot 'native/GoogleTokenStore.cs') (Join-Path $PSScriptRoot 'GoogleCalendarOffline.cs')
if($LASTEXITCODE -ne 0){throw 'Compile failed'}
& $slateTestExe $slateRun
if($LASTEXITCODE -ne 0){throw "Tests failed. Report: $slateRun"}
Write-Output "Report: $slateRun"
