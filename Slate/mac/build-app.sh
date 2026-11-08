#!/bin/zsh
set -euo pipefail

script_dir=${0:A:h}
slate_dir=${script_dir:h}
windows_dir="$slate_dir/windows"
release_dir="$script_dir/release"
app_dir="$release_dir/Slate.app"
build_tmp="$script_dir/.build/tmp"
helper_name=SlateCredentials.xpc
helper_identifier=com.idoji.slate.credentials.v1
helper_protocol=1
helper_flags='-fobjc-arc -fblocks -fmodules -O2 -mmacosx-version-min=13.0 -framework Foundation -framework Security'

# An ad-hoc designated requirement changes on every build. Never silently
# replace an installed app with that identity: legacy Keychain trust is lost.
local_only=${SLATE_LOCAL_ONLY:-0}
[[ "$local_only" == 0 || "$local_only" == 1 ]] || { print -u2 'SLATE_LOCAL_ONLY는 0 또는 1만 허용합니다.'; exit 1; }
signing_identity=${SLATE_SIGNING_IDENTITY:-}
if [[ "$local_only" == 1 ]]; then
  # Explicit owner-requested local release: use valid ad-hoc signing without a
  # private Keychain key. Credential/XPC/Google paths are compiled closed.
  signing_identity=-
  [[ -n "${SLATE_SIGNING_CERT_SHA1:-}" ]] || { print -u2 '고정 helper 보존 검증용 공개 인증서 지문이 필요합니다.'; exit 1; }
  print '로컬 전용 업데이트: 계정 접근 중지, 기존 로그인·고정 helper 보존'
fi
if [[ -z "$signing_identity" ]]; then
  if [[ "${SLATE_ALLOW_ADHOC:-0}" != 1 ]]; then
    print -u2 '고정 코드 서명 인증서가 필요합니다. SLATE_SIGNING_IDENTITY를 설정하세요.'
    print -u2 '격리된 테스트만 SLATE_ALLOW_ADHOC=1로 실행할 수 있습니다. 설치용으로 사용하지 마세요.'
    exit 1
  fi
  signing_identity=-
  print -u2 '경고: 테스트 전용 ad-hoc 빌드입니다. 업데이트 시 키체인 신원이 유지되지 않습니다.'
fi

# A self-signed leaf does NOT give legacy Keychain a stable team partition.
# Keep the tiny credential process byte-for-byte unchanged across main updates.
# The explicit fingerprint is public certificate metadata, not a private key.
signing_certificate=${SLATE_SIGNING_CERT_SHA1:-$signing_identity}
signing_certificate=${(L)signing_certificate}
if [[ ! "$signing_certificate" =~ '^[0-9a-f]{40}$' ]]; then
  print -u2 'Credential helper에는 인증서 SHA-1이 필요합니다. SLATE_SIGNING_IDENTITY를 인증서 지문으로 지정하거나 SLATE_SIGNING_CERT_SHA1을 설정하세요.'
  print -u2 'Ad-hoc 테스트는 네이티브 --self-test를 직접 컴파일해 실행하세요. Credential helper 배포에는 사용할 수 없습니다.'
  exit 1
fi
client_requirement="identifier \"com.idoji.slate\" and certificate leaf = H\"$signing_certificate\""

fail_build() { print -u2 -- "$*"; exit 1; }
sign_bundle() {
  if [[ "$signing_identity" == - ]]; then
    # Explicit local/test mode only; ad-hoc signing never accesses a private key.
    /usr/bin/codesign --force --sign - --options runtime "$1"
  else
    node "$script_dir/sign-without-ui.mjs" "$signing_certificate" "$1"
  fi
}
plist_value() { /usr/libexec/PlistBuddy -c "Print :$2" "$1"; }
helper_cdhash() { /usr/bin/codesign -d --verbose=4 "$1" 2>&1 | /usr/bin/sed -n 's/^CDHash=//p'; }
helper_bundle_digest() {
  # No symlinks: all frozen helper contents must be self-contained signed files.
  [[ -z "$(/usr/bin/find "$1" -type l -print -quit)" ]] || fail_build 'Credential helper에 심볼릭 링크가 있습니다.'
  (cd "$1" && /usr/bin/find . -type f -print0 | LC_ALL=C /usr/bin/sort -z | /usr/bin/xargs -0 /usr/bin/shasum -a 256) | /usr/bin/shasum -a 256 | /usr/bin/awk '{print $1}'
}
verify_frozen_helper() {
  local bundle="$1" manifest="$1/Contents/Resources/FrozenCredentialService.plist" info="$1/Contents/Info.plist"
  [[ -f "$manifest" && -f "$info" ]] || fail_build '고정 Credential helper의 검증 manifest가 없습니다.'
  [[ "$(plist_value "$info" CFBundleIdentifier)" == "$helper_identifier" ]] || fail_build 'Credential helper 식별자가 다릅니다.'
  [[ "$(plist_value "$manifest" ProtocolVersion)" == "$helper_protocol" ]] || fail_build 'Credential helper protocol이 다릅니다.'
  [[ "$(plist_value "$manifest" SourceDigest)" == "$helper_source_digest" ]] || fail_build 'Credential helper 소스/빌드 입력이 변경됐습니다. 자동 재빌드하지 않습니다. 명시적인 helper 교체 및 계정 이관이 필요합니다.'
  [[ "$(plist_value "$manifest" SigningCertificateSHA1)" == "$signing_certificate" ]] || fail_build 'Credential helper 인증서가 다릅니다.'
  [[ "$(plist_value "$manifest" ClientRequirement)" == "$client_requirement" ]] || fail_build 'Credential helper 호출자 제한이 다릅니다.'
  /usr/bin/codesign --verify --strict --all-architectures --verbose=2 -R="identifier \"$helper_identifier\" and certificate leaf = H\"$signing_certificate\"" "$bundle"
  local details
  details=$(/usr/bin/codesign -d --verbose=4 "$bundle" 2>&1)
  [[ "$details" == *'(runtime)'* ]] || fail_build 'Credential helper hardened runtime 서명이 없습니다.'
  local entitlement_dump
  entitlement_dump=$(/usr/bin/codesign -d --entitlements :- "$bundle" 2>/dev/null)
  [[ -z "$entitlement_dump" ]] || fail_build 'Credential helper는 임의 entitlement가 없는 고정 실행 파일이어야 합니다.'
}

command -v node >/dev/null || { print -u2 "Node.js 22.12 이상이 필요합니다."; exit 1; }
command -v clang >/dev/null || { print -u2 "Xcode Command Line Tools의 clang이 필요합니다."; exit 1; }
mkdir -p "$build_tmp"
export TMPDIR="$build_tmp"

cd "$windows_dir"
if [[ "${SLATE_SKIP_INSTALL:-0}" != 1 ]]; then
  command -v pnpm >/dev/null || { print -u2 "pnpm 11.19.0 이상이 필요합니다."; exit 1; }
  pnpm install --frozen-lockfile --store-dir "$slate_dir/.pnpm-store"
fi
# Direct local runners also keep a verified offline build from pnpm's implicit
# dependency reinstallation/network checks when the dependency tree was copied.
node --import tsx --test tests/*.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build --configLoader runner

cd "$script_dir"
mkdir -p ".build/ModuleCache" "$release_dir"
# Only inputs that affect the helper are fingerprinted. Main/UI version changes
# deliberately do not rebuild it. Tests are included because they are compiled
# into the helper's isolated --self-test mode.
helper_inputs=(native/SlateCredentialProtocol.h native/SlateCredentialStore.h native/SlateCredentialService.m Resources/CredentialService-Info.plist)
[[ ! -f native/SlateCredentialStoreTests.h ]] || helper_inputs+=(native/SlateCredentialStoreTests.h)
for input in "${helper_inputs[@]}"; do [[ -f "$input" ]] || fail_build "Credential helper 소스 누락: $input"; done
helper_source_digest=$({
  /usr/bin/shasum -a 256 "${helper_inputs[@]}"
  print -r -- "protocol=$helper_protocol" "flags=$helper_flags" "signing=--options runtime;no-entitlements" "leaf=$signing_certificate" "client=$client_requirement"
} | /usr/bin/shasum -a 256 | /usr/bin/awk '{print $1}')

installed_app=${SLATE_SIGNED_BASELINE_APP:-/Applications/Slate.app}
[[ "$installed_app" == /* && "$installed_app" == *.app ]] || fail_build '검증 기준은 보존된 서명 앱의 절대 경로여야 합니다.'
installed_helper="$installed_app/Contents/XPCServices/$helper_name"
installed_cdhash=''
installed_bundle_digest=''
if [[ -e "$installed_helper" ]]; then
  [[ "${SLATE_CREATE_CREDENTIAL_SERVICE:-0}" != 1 ]] || fail_build '설치된 고정 Credential helper가 이미 있습니다. 새 cache 생성은 자동 업데이트가 아니라 별도 계정 이관 계획이 필요합니다.'
  # Pins are authoritative only after the installed main's signature and exact
  # signing certificate have been verified. Never trust a loose Info.plist.
  /usr/bin/codesign --verify --strict --all-architectures --verbose=2 -R="$client_requirement" "$installed_app"
  installed_cdhash=$(plist_value "$installed_app/Contents/Info.plist" SlateCredentialServiceCDHash)
  installed_bundle_digest=$(plist_value "$installed_app/Contents/Info.plist" SlateCredentialServiceBundleDigest)
  [[ "$installed_cdhash" =~ '^[0-9a-f]{40}$' && "$installed_bundle_digest" =~ '^[0-9a-f]{64}$' ]] || fail_build '설치된 앱의 Credential helper 고정값을 검증하지 못했습니다.'
  verify_frozen_helper "$installed_helper"
  [[ "$(helper_cdhash "$installed_helper")" == "$installed_cdhash" && "$(helper_bundle_digest "$installed_helper")" == "$installed_bundle_digest" ]] || fail_build '설치된 Credential helper가 서명된 앱의 고정값과 다릅니다.'
elif [[ -f "$installed_app/Contents/Info.plist" ]] && /usr/libexec/PlistBuddy -c 'Print :SlateCredentialServiceCDHash' "$installed_app/Contents/Info.plist" >/dev/null 2>&1; then
  fail_build '설치된 앱에 고정 helper 기록이 있지만 실행 파일이 없습니다. 새 helper를 자동 생성하지 않습니다. 원본 복원 또는 별도 계정 이관이 필요합니다.'
fi

helper_cache=${SLATE_CREDENTIAL_SERVICE_CACHE:-}
if [[ -z "$helper_cache" ]]; then
  if [[ -d "$installed_helper" ]]; then
    helper_cache="$installed_helper"
  else
    helper_cache="$script_dir/.build/frozen/$helper_name"
  fi
fi
[[ "$helper_cache" == /* ]] || fail_build 'SLATE_CREDENTIAL_SERVICE_CACHE에는 .xpc bundle의 절대 경로를 지정하세요.'
if [[ "${SLATE_CREATE_CREDENTIAL_SERVICE:-0}" == 1 ]]; then
  [[ ! -e "$helper_cache" ]] || fail_build '고정 helper가 이미 있습니다. 덮어쓰거나 다시 서명하지 않습니다.'
  [[ "$helper_cache" != /Applications/* ]] || fail_build '새 helper를 /Applications에 직접 생성할 수 없습니다. 먼저 격리된 cache 경로를 지정하세요.'
  helper_stage=$(mktemp -d "$build_tmp/credential-stage.XXXXXX")
  helper_bundle="$helper_stage/$helper_name"
  mkdir -p "$helper_bundle/Contents/MacOS" "$helper_bundle/Contents/Resources"
  cp Resources/CredentialService-Info.plist "$helper_bundle/Contents/Info.plist"
  helper_manifest="$helper_bundle/Contents/Resources/FrozenCredentialService.plist"
  /usr/bin/plutil -create xml1 "$helper_manifest"
  /usr/bin/plutil -insert ProtocolVersion -integer "$helper_protocol" "$helper_manifest"
  /usr/bin/plutil -insert SourceDigest -string "$helper_source_digest" "$helper_manifest"
  /usr/bin/plutil -insert SigningCertificateSHA1 -string "$signing_certificate" "$helper_manifest"
  /usr/bin/plutil -insert ClientRequirement -string "$client_requirement" "$helper_manifest"
  CLANG_MODULE_CACHE_PATH="$script_dir/.build/ModuleCache" clang ${=helper_flags} \
    "-DSLATE_CLIENT_REQUIREMENT=\"${client_requirement//\"/\\\"}\"" \
    native/SlateCredentialService.m -o "$helper_bundle/Contents/MacOS/SlateCredentials"
  "$helper_bundle/Contents/MacOS/SlateCredentials" --self-test
  sign_bundle "$helper_bundle"
  verify_frozen_helper "$helper_bundle"
  mkdir -p "${helper_cache:h}"
  # Atomic publication of a new cache only; never replace an existing helper.
  [[ ! -e "$helper_cache" ]] || fail_build 'Credential helper cache가 빌드 중 생성되었습니다. 중단합니다.'
  mv "$helper_bundle" "$helper_cache"
elif [[ ! -d "$helper_cache" ]]; then
  fail_build '고정 Credential helper를 찾지 못했습니다. 최초 생성에만 SLATE_CREATE_CREDENTIAL_SERVICE=1과 별도 cache 경로를 지정하세요.'
fi
verify_frozen_helper "$helper_cache"
frozen_cdhash=$(helper_cdhash "$helper_cache")
[[ "$frozen_cdhash" =~ '^[0-9a-f]{40}$' ]] || fail_build 'Credential helper cdhash를 검증하지 못했습니다.'
frozen_bundle_digest=$(helper_bundle_digest "$helper_cache")
if [[ -n "$installed_cdhash" ]]; then
  [[ "$frozen_cdhash" == "$installed_cdhash" && "$frozen_bundle_digest" == "$installed_bundle_digest" ]] || fail_build '선택한 cache는 설치된 고정 Credential helper와 다릅니다. 별도 계정 이관 없이 교체할 수 없습니다.'
fi

CLANG_MODULE_CACHE_PATH="$script_dir/.build/ModuleCache" clang -fobjc-arc -fmodules -O2 -mmacosx-version-min=13.0 -DSLATE_LOCAL_ONLY="$local_only" \
  -framework Cocoa -framework WebKit -framework Security -framework LocalAuthentication -lsqlite3 \
  "native/SlateMac.m" -o ".build/Slate"
app_stage=$(mktemp -d "$build_tmp/app-stage.XXXXXX")
staged_app="$app_stage/Slate.app"
mkdir -p "$staged_app/Contents/MacOS" "$staged_app/Contents/Resources/web" "$staged_app/Contents/XPCServices"
cp ".build/Slate" "$staged_app/Contents/MacOS/Slate"
cp "Resources/Info.plist" "$staged_app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Add :SlateLocalOnly bool $([[ "$local_only" == 1 ]] && print true || print false)" "$staged_app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c 'Add :SlateWindowsBaseline string 0.6.161' "$staged_app/Contents/Info.plist"
zsh "$script_dir/build-icon.sh" "$staged_app/Contents/Resources/Slate.icns"
zsh "$script_dir/tests/icon-bundle.sh" "$staged_app"
cp -R "$windows_dir/dist/." "$staged_app/Contents/Resources/web/"
if [[ -n "${SLATE_GOOGLE_OAUTH_JSON:-}" ]]; then
  node - "$SLATE_GOOGLE_OAUTH_JSON" "$staged_app/Contents/Resources/GoogleOAuth.json" <<'SLATE_OAUTH'
const fs = require('node:fs');
const source = process.argv[2], destination = process.argv[3];
const stat = fs.lstatSync(source);
if (!stat.isFile() || stat.size > 65536) throw new Error('Expected a regular Desktop OAuth JSON under 64 KiB');
const bytes = fs.readFileSync(source), installed = JSON.parse(bytes).installed;
if (!installed || !/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(installed.client_id) || !installed.client_secret) throw new Error('Expected Google Desktop app OAuth JSON');
fs.writeFileSync(destination, bytes, {mode:0o600});
SLATE_OAUTH
fi
# This policy belongs to the Mac host only. Keep the shared Windows artifact
# unchanged, and seal the injected document with the main app signature.
node - "$staged_app/Contents/Resources/web/index.html" <<'SLATE_CSP'
const fs = require('node:fs');
const file = process.argv[2];
const html = fs.readFileSync(file, 'utf8');
if (html.split('<head>').length !== 2 || /http-equiv\s*=\s*["']Content-Security-Policy/i.test(html)) {
  throw new Error('Expected one unmodified web document head for the Mac CSP');
}
const policy = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src https:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
fs.writeFileSync(file, html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}">`));
SLATE_CSP
cp -R "$helper_cache" "$staged_app/Contents/XPCServices/$helper_name"
[[ "$(helper_bundle_digest "$staged_app/Contents/XPCServices/$helper_name")" == "$frozen_bundle_digest" ]] || fail_build 'Credential helper 복사 중 내용이 달라졌습니다.'
/usr/libexec/PlistBuddy -c "Add :SlateCredentialServiceCDHash string $frozen_cdhash" "$staged_app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Add :SlateCredentialServiceSourceDigest string $helper_source_digest" "$staged_app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Add :SlateCredentialServiceBundleDigest string $frozen_bundle_digest" "$staged_app/Contents/Info.plist"
# Nested helper is already signed. Never use --deep to sign it again.
sign_bundle "$staged_app"
if [[ "$local_only" == 1 ]]; then
  codesign --verify --strict --verbose=2 -R='identifier "com.idoji.slate"' "$staged_app"
  [[ "$(codesign -d --verbose=4 "$staged_app" 2>&1)" == *'Signature=adhoc'* ]] || fail_build '로컬 전용 앱 서명이 ad-hoc이 아닙니다.'
else
  codesign --verify --strict --verbose=2 -R="$client_requirement" "$staged_app"
fi
verify_frozen_helper "$staged_app/Contents/XPCServices/$helper_name"
[[ "$(helper_cdhash "$staged_app/Contents/XPCServices/$helper_name")" == "$frozen_cdhash" && "$(helper_bundle_digest "$staged_app/Contents/XPCServices/$helper_name")" == "$frozen_bundle_digest" ]] || fail_build 'Main 서명 후 Credential helper가 변경됐습니다.'
"$staged_app/Contents/MacOS/Slate" --self-test
if [[ -e "$app_dir" ]]; then
  previous_app="$release_dir/Slate.previous.$(date -u +%Y%m%dT%H%M%SZ).$(uuidgen).app"
  mv "$app_dir" "$previous_app"
fi
mv "$staged_app" "$app_dir"
print "완료: $app_dir"
