#!/bin/zsh
set -euo pipefail

# Synthetic app bundles; the executable requests ping only. No credential,
# migration, user database, normal app UI, or real Keychain data is accessed.
# Supply certificate metadata at runtime; never check personal identities in.
if (( $# != 3 )); then
  print -u2 'usage: run-credential-peer-probes.sh /absolute/SlateCredentials.xpc CERTIFICATE_SHA1 /absolute/output-directory'
  exit 64
fi
probe_helper=${1:A}
probe_certificate=${(L)2}
probe_output=${3:A}
probe_script_dir=${0:A:h}
[[ "$1" == /* && "$3" == /* ]] || { print -u2 'Absolute helper/output paths required.'; exit 64; }
[[ -d "$probe_helper" && "$probe_certificate" =~ '^[0-9a-f]{40}$' ]] || { print -u2 'Valid helper and certificate fingerprint required.'; exit 64; }
/usr/bin/codesign --verify --strict --all-architectures "$probe_helper"
probe_helper_hash=$(/usr/bin/codesign -d --verbose=4 "$probe_helper" 2>&1 | /usr/bin/sed -n 's/^CDHash=//p')
[[ "$probe_helper_hash" =~ '^[0-9a-f]{40}$' ]] || { print -u2 'Missing helper code hash.'; exit 65; }
probe_requirement="identifier \"com.idoji.slate.credentials.v1\" and cdhash H\"$probe_helper_hash\""
probe_wrong_hash=0000000000000000000000000000000000000000
[[ "$probe_helper_hash" != "$probe_wrong_hash" ]] || { print -u2 'Unexpected zero helper hash.'; exit 65; }
probe_wrong_requirement="identifier \"com.idoji.slate.credentials.v1\" and cdhash H\"$probe_wrong_hash\""
mkdir -p "$probe_output"
probe_run=$(mktemp -d "$probe_output/matrix.XXXXXX")
mkdir -p "$probe_run/ModuleCache"
CLANG_MODULE_CACHE_PATH="$probe_run/ModuleCache" clang -fobjc-arc -fblocks -fmodules -O2 -mmacosx-version-min=13.0 \
  -framework Foundation -framework Security \
  "$probe_script_dir/credential-peer-probe.m" -o "$probe_run/credential-peer-probe"

probe_case() {
  local case_name="$1" bundle_identifier="$2" signing_identity="$3" expectation="$4" peer_requirement="$5"
  local case_app="$probe_run/$case_name.app" case_info="$probe_run/$case_name.app/Contents/Info.plist"
  mkdir -p "$case_app/Contents/MacOS" "$case_app/Contents/XPCServices"
  cp "$probe_run/credential-peer-probe" "$case_app/Contents/MacOS/CredentialPeerProbe"
  cp -R "$probe_helper" "$case_app/Contents/XPCServices/SlateCredentials.xpc"
  /usr/bin/plutil -create xml1 "$case_info"
  /usr/bin/plutil -insert CFBundleIdentifier -string "$bundle_identifier" "$case_info"
  /usr/bin/plutil -insert CFBundleExecutable -string CredentialPeerProbe "$case_info"
  /usr/bin/plutil -insert CFBundleName -string CredentialPeerProbe "$case_info"
  /usr/bin/plutil -insert CFBundlePackageType -string APPL "$case_info"
  /usr/bin/plutil -insert CFBundleShortVersionString -string 1.0 "$case_info"
  /usr/bin/plutil -insert CFBundleVersion -string 1 "$case_info"
  /usr/bin/plutil -insert LSMinimumSystemVersion -string 13.0 "$case_info"
  # Never --deep: the nested, frozen helper must retain the original signature.
  /usr/bin/codesign --sign "$signing_identity" --identifier "$bundle_identifier" --options runtime "$case_app"
  /usr/bin/codesign --verify --strict --all-architectures "$case_app"
  /usr/bin/codesign --verify --strict --all-architectures "$case_app/Contents/XPCServices/SlateCredentials.xpc"
  local copied_hash=$(/usr/bin/codesign -d --verbose=4 "$case_app/Contents/XPCServices/SlateCredentials.xpc" 2>&1 | /usr/bin/sed -n 's/^CDHash=//p')
  [[ "$copied_hash" == "$probe_helper_hash" ]] || { print -u2 'Helper changed while creating a probe.'; exit 66; }
  /usr/bin/diff -rq "$probe_helper" "$case_app/Contents/XPCServices/SlateCredentials.xpc"
  local case_exit
  if "$case_app/Contents/MacOS/CredentialPeerProbe" "$expectation" "$peer_requirement" >"$probe_run/$case_name.log" 2>&1; then
    case_exit=0
  else
    case_exit=$?
  fi
  print -r -- "$case_name exit=$case_exit helper_cdhash=$copied_hash"
  /bin/cat "$probe_run/$case_name.log"
  # A timeout never counts as denial. The binary returns 70 for that case.
  [[ "$case_exit" == 0 ]] || return "$case_exit"
}

print -r -- "artifacts=$probe_run"
probe_case positive com.idoji.slate "$probe_certificate" --expect-allowed "$probe_requirement"
probe_case wrong-identifier com.idoji.slate.peer-probe "$probe_certificate" --expect-denied "$probe_requirement"
probe_case wrong-certificate com.idoji.slate - --expect-denied "$probe_requirement"
probe_case wrong-helper-pin com.idoji.slate "$probe_certificate" --expect-denied "$probe_wrong_requirement"
print 'All peer probes passed. Helper artifacts preserved; ping-only, no credential calls.'
