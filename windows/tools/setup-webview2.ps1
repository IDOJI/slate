$ErrorActionPreference='Stop'
$version='1.0.2903.40'
$destination=Join-Path $PSScriptRoot "WebView2-$version"
if(Test-Path -LiteralPath $destination){Write-Output 'SDK directory already exists; inspect it if incomplete.';exit 0}
$package=Join-Path $PSScriptRoot ("WebView2-$version-"+[Guid]::NewGuid().ToString('N')+'.nupkg')
Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $package
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::ExtractToDirectory($package,$destination)
Write-Output "SDK extracted to $destination; original download preserved."
