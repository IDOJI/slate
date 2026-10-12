$ErrorActionPreference='Stop'
$slateRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if(-not $slateRoot.StartsWith('C:\',[StringComparison]::OrdinalIgnoreCase)){throw 'C: only'}
$slateRun=Join-Path $PSScriptRoot ('native/google-write-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+[Guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $slateRun | Out-Null
$slateTestExe=Join-Path $slateRun 'GoogleOffline.exe'
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /target:exe /platform:x64 /utf8output /langversion:5 "/out:$slateTestExe" /reference:System.dll /reference:System.Core.dll /reference:System.Security.dll /reference:System.Web.Extensions.dll (Join-Path $slateRoot 'native/Repository.cs') (Join-Path $slateRoot 'native/SyncStore.cs') (Join-Path $slateRoot 'native/Sqlite.cs') (Join-Path $slateRoot 'native/GoogleCalendar.cs') (Join-Path $slateRoot 'native/GoogleCalendarWrites.cs') (Join-Path $slateRoot 'native/GoogleTokenStore.cs') (Join-Path $PSScriptRoot 'GoogleCalendarOffline.cs')
if($LASTEXITCODE -ne 0){throw 'Compile failed'}
& $slateTestExe $slateRun
if($LASTEXITCODE -ne 0){throw "Tests failed. Report: $slateRun"}
Write-Output "Report: $slateRun"
