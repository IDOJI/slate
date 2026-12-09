$ErrorActionPreference='Stop'
$slateRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if($slateRoot -notmatch '^C:\\'){throw 'Run this isolated test from a normal C: folder.'}
$slateRun=Join-Path $PSScriptRoot ('native/keep-both-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+[Guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $slateRun | Out-Null
$slateExe=Join-Path $slateRun 'KeepBothOffline.exe'
$slateSources=@((Get-ChildItem -LiteralPath (Join-Path $slateRoot 'native') -Filter 'Repository*.cs').FullName)
if(Test-Path -LiteralPath (Join-Path $slateRoot 'native/SyncStore.cs')){$slateSources+=(Join-Path $slateRoot 'native/SyncStore.cs')}
foreach($name in @('KeepBoth.cs','Sqlite.cs','UnicodeNames.cs','SelfTestKeepBoth.cs')){$slateSources+=(Join-Path $slateRoot "native/$name")}
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /target:exe /platform:x64 /utf8output /langversion:5 "/out:$slateExe" /reference:System.dll /reference:System.Core.dll /reference:System.Security.dll /reference:System.Web.Extensions.dll @slateSources (Join-Path $PSScriptRoot 'KeepBothOffline.cs')
if($LASTEXITCODE -ne 0){throw 'Keep-both test compilation failed'}
& $slateExe $slateRun
if($LASTEXITCODE -ne 0){throw "Keep-both tests failed. Artifacts: $slateRun"}
Write-Output "Preserved test artifacts: $slateRun"
