param([string]$Revision='HEAD')
$ErrorActionPreference='Stop'
$slateRepo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
if(-not $slateRepo.StartsWith('C:\',[StringComparison]::OrdinalIgnoreCase)){throw 'C: 경로에서만 실행할 수 있습니다.'}
$slateCommit=(& git -C $slateRepo rev-parse --verify "$Revision^{commit}").Trim()
if($LASTEXITCODE -ne 0){throw '커밋을 확인할 수 없습니다.'}
$slatePackage=(& git -C $slateRepo show "${slateCommit}:Slate/windows/package.json") -join "`n"
if($LASTEXITCODE -ne 0){throw '해당 커밋에 Slate 소스가 없습니다.'}
$slateVersion=($slatePackage | ConvertFrom-Json).version
if($slateVersion -notmatch '^\d+\.\d+\.\d+$'){throw '버전 형식이 올바르지 않습니다.'}
$slateSnapshotDir=Join-Path $PSScriptRoot 'snapshots'
[IO.Directory]::CreateDirectory($slateSnapshotDir) | Out-Null
$slateZip=Join-Path $slateSnapshotDir "Slate-$slateVersion-$($slateCommit.Substring(0,12))-source.zip"
if(-not (Test-Path -LiteralPath $slateZip)){
  & git -C $slateRepo archive --format=zip "--output=$slateZip" "${slateCommit}:Slate"
  if($LASTEXITCODE -ne 0){throw '스냅샷 저장에 실패했습니다.'}
  $slateRecord=[ordered]@{version=$slateVersion;commit=$slateCommit;createdAt=[DateTimeOffset]::Now.ToString('o');archive=$slateZip;sha256=(Get-FileHash -LiteralPath $slateZip -Algorithm SHA256).Hash}
  [IO.File]::AppendAllText((Join-Path $PSScriptRoot 'history.jsonl'),(($slateRecord | ConvertTo-Json -Compress)+"`n"),[Text.UTF8Encoding]::new($false))
}
Write-Output $slateZip
