param([switch]$SkipTests,[string]$OutputDirectory='release',[string]$GoogleOAuthJson=$env:SLATE_GOOGLE_OAUTH_JSON)
$ErrorActionPreference = 'Stop'
$slateRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)
if (-not $slateRoot.StartsWith('C:\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Slate must be built in a normal folder on C:.' }
$compiler = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$sdk = Join-Path $slateRoot 'tools\WebView2-1.0.2903.40'
$release = [IO.Path]::GetFullPath((Join-Path $slateRoot $OutputDirectory))
if (-not $release.StartsWith($slateRoot + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Build output must remain inside the Slate project.' }
foreach ($file in @('dist\index.html','dist\app.js','dist\style.css')) {
    if (-not (Test-Path -LiteralPath (Join-Path $slateRoot $file))) { throw "Missing $file. Build the frontend first." }
}
if (-not (Test-Path -LiteralPath (Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.Core.dll'))) { throw 'Missing WebView2 SDK. See tools/README.md for the official download.' }
New-Item -ItemType Directory -Force -Path $release | Out-Null
$arguments = @('/nologo','/target:winexe','/platform:x64','/optimize+','/utf8output','/langversion:5',
    "/out:$release\Slate.exe", "/win32manifest:$slateRoot\native\app.manifest",
    '/reference:System.dll','/reference:System.Core.dll','/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll','/reference:System.Security.dll',
    "/reference:$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll", "/reference:$sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll",
    "/resource:$slateRoot\dist\index.html,Slate.Web.index.html", "/resource:$slateRoot\dist\app.js,Slate.Web.app.js", "/resource:$slateRoot\dist\style.css,Slate.Web.style.css")
if (Test-Path -LiteralPath (Join-Path $slateRoot 'native\slate.ico')) {
    $arguments += "/win32icon:$slateRoot\native\slate.ico"
    $arguments += "/resource:$slateRoot\native\slate.ico,Slate.Icon"
}
if ($GoogleOAuthJson) {
    if (-not [IO.Path]::GetFullPath($GoogleOAuthJson).StartsWith('C:\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Copy the Desktop OAuth JSON to a normal C: folder first.' }
    $oauthFile = Get-Item -LiteralPath $GoogleOAuthJson
    if ($oauthFile.Length -gt 65536 -or ($oauthFile.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Use a regular Desktop OAuth JSON under 64 KiB.' }
    $oauth = Get-Content -LiteralPath $oauthFile.FullName -Raw | ConvertFrom-Json
    if (-not $oauth.installed -or $oauth.installed.client_id -notmatch '^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$' -or -not $oauth.installed.client_secret) { throw 'Expected Google Desktop app OAuth JSON.' }
    $arguments += "/resource:$($oauthFile.FullName),Slate.GoogleOAuth"
}
$arguments += (Get-ChildItem -LiteralPath (Join-Path $slateRoot 'native') -Filter '*.cs').FullName
& $compiler @arguments
if ($LASTEXITCODE -ne 0) { throw "C# compiler failed with exit code $LASTEXITCODE" }
Copy-Item -LiteralPath (Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.Core.dll') -Destination $release -Force
Copy-Item -LiteralPath (Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.WinForms.dll') -Destination $release -Force
Copy-Item -LiteralPath (Join-Path $sdk 'build\native\x64\WebView2Loader.dll') -Destination $release -Force
Copy-Item -LiteralPath (Join-Path $slateRoot 'native\Slate.exe.config') -Destination $release -Force
Copy-Item -LiteralPath (Join-Path $sdk 'LICENSE.txt') -Destination (Join-Path $release 'Microsoft.WebView2.LICENSE.txt') -Force
Copy-Item -LiteralPath (Join-Path $sdk 'NOTICE.txt') -Destination (Join-Path $release 'Microsoft.WebView2.NOTICE.txt') -Force
if (-not $SkipTests) {
    $runId = 'run-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [Guid]::NewGuid().ToString('N').Substring(0,8)
    $testOutput = Join-Path $slateRoot "tests\native\$runId"
    $process = Start-Process -FilePath (Join-Path $release 'Slate.exe') -ArgumentList @('--self-test',('"' + $testOutput + '"')) -WindowStyle Hidden -PassThru -Wait
    if ($process.ExitCode -ne 0) { throw "Native self-tests failed. Read $testOutput\native-self-test.json" }
    $report = Get-Content -LiteralPath (Join-Path $testOutput 'native-self-test.json') -Raw | ConvertFrom-Json
    Write-Output "Native checks passed: $($report.count). Report: $testOutput\native-self-test.json"
}
Write-Output "Built $release\Slate.exe"
