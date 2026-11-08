$ErrorActionPreference='Stop'
$slateRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if($slateRoot -notmatch '^[CD]:\\'){throw 'Use a normal folder on C: or D:.'}
$slateRun=Join-Path $PSScriptRoot ('native/sync-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+[Guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $slateRun | Out-Null
$slateTestExe=Join-Path $slateRun 'SyncOffline.exe'
$slateSources=@((Get-ChildItem -LiteralPath (Join-Path $slateRoot 'native') -Filter 'Repository*.cs').FullName)
$slateSources+=(Join-Path $slateRoot 'native/SyncStore.cs'),(Join-Path $slateRoot 'native/Sqlite.cs'),(Join-Path $slateRoot 'native/UnicodeNames.cs')
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /target:exe /platform:x64 /utf8output /langversion:5 "/out:$slateTestExe" /reference:System.dll /reference:System.Core.dll /reference:System.Security.dll /reference:System.Web.Extensions.dll @slateSources (Join-Path $PSScriptRoot 'SyncOffline.cs')
if($LASTEXITCODE -ne 0){throw 'Compile failed'}
& $slateTestExe $slateRun
if($LASTEXITCODE -ne 0){throw "Tests failed. Report: $slateRun"}
Write-Output "Report: $slateRun"
