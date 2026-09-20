param([string]$Name='Slate-0.4.0-win-x64.zip',[string]$SourceDirectory='release')
$ErrorActionPreference='Stop'
$slateRoot=[IO.Path]::GetFullPath($PSScriptRoot)
if(-not $slateRoot.StartsWith('C:\',[StringComparison]::OrdinalIgnoreCase)){throw 'Use a normal C: folder.'}
if([IO.Path]::GetFileName($Name) -ne $Name){throw 'Name must be a plain ZIP file name.'}
$slateDestination=Join-Path $slateRoot $Name
if(Test-Path -LiteralPath $slateDestination){throw 'Archive already exists. Choose a new name; existing files are preserved.'}
$slateRelease=[IO.Path]::GetFullPath((Join-Path $slateRoot $SourceDirectory))
if(-not $slateRelease.StartsWith($slateRoot + '\', [StringComparison]::OrdinalIgnoreCase)){throw 'Release source must remain inside the Slate project.'}
$slateFiles=@('Slate.exe','Slate.exe.config','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','Microsoft.WebView2.LICENSE.txt','Microsoft.WebView2.NOTICE.txt','THIRD-PARTY-NOTICES.txt','시작하기.txt')
$slatePaths=@()
foreach($slateFile in $slateFiles){
  $slatePath=Join-Path $slateRelease $slateFile
  if(-not(Test-Path -LiteralPath $slatePath -PathType Leaf)){throw "Missing release file: $slateFile"}
  $slatePaths+=$slatePath
}
# An explicit file allowlist keeps every database, token and test profile out of the ZIP.
Compress-Archive -LiteralPath $slatePaths -DestinationPath $slateDestination -CompressionLevel Optimal
Get-FileHash -LiteralPath $slateDestination -Algorithm SHA256 | Select-Object Hash,Path
