"""Stage a signed Slate update and apply it when the owner quits the Mac app."""
import ctypes
import fcntl
import os
import plistlib
import re
import select
import subprocess
import sys
import tempfile
from contextlib import closing, contextmanager
from pathlib import Path

TARGET = Path('/Applications/Slate.app')
UPDATES = Path.home() / 'Library/Application Support/Slate/Updates'
LABEL = 'com.idoji.slate.install-on-quit'


def plist(path):
    return plistlib.loads(path.read_bytes())


def info(app):
    return plist(app / 'Contents/Info.plist')


def checked_hash(app, certificate):
    requirement = 'identifier "com.idoji.slate" and certificate leaf = H"' + certificate + '"'
    subprocess.run(['/usr/bin/codesign', '--verify', '--deep', '--strict', '-R=' + requirement, app], check=True)
    report = subprocess.check_output(['/usr/bin/codesign', '-dv', '--verbose=4', app], stderr=subprocess.STDOUT, text=True)
    return re.search(r'^CDHash=([0-9a-f]{40})$', report, re.M)[1]


def certificate():
    manifest = TARGET / 'Contents/XPCServices/SlateCredentials.xpc/Contents/Resources/FrozenCredentialService.plist'
    fingerprint = plist(manifest)['SigningCertificateSHA1']
    if not re.fullmatch('[0-9a-fA-F]{40}', fingerprint):
        raise ValueError('Invalid Slate signing certificate fingerprint')
    return fingerprint


@contextmanager
def update_lock():
    with (UPDATES / 'update.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        yield


def running_pid(executable):
    pattern = '^' + re.escape(str(executable)) + '( |$)'
    matches = subprocess.run(['/usr/bin/pgrep', '-u', str(os.getuid()), '-f', pattern], capture_output=True, text=True)
    if matches.returncode == 1:
        return None
    matches.check_returncode()
    return int(matches.stdout.splitlines()[0])


def wait_for_exit(executable):
    while (pid := running_pid(executable)) is not None:
        with closing(select.kqueue()) as queue:
            watch = select.kevent(pid, filter=select.KQ_FILTER_PROC, flags=select.KQ_EV_ADD, fflags=select.KQ_NOTE_EXIT)
            try:
                queue.control([watch], 1, None)
            except ProcessLookupError:
                continue


def apply():
    pending = UPDATES / 'queue/pending.plist'
    executable = TARGET / 'Contents/MacOS/Slate'
    while pending.exists():
        wait_for_exit(executable)
        with update_lock():
            if not pending.exists():
                return
            receipt = plist(pending)
            if not re.fullmatch('[0-9a-f]{40}', receipt['new']):
                raise ValueError('Invalid staged build')
            folder = UPDATES / receipt['new']
            staged = folder / 'Slate.app'
            try:
                current = checked_hash(TARGET, receipt['certificate'])
                if current != receipt['new']:
                    if current != receipt['old'] or checked_hash(staged, receipt['certificate']) != receipt['new']:
                        raise ValueError('The installed or staged copy changed')
                    # Signature checks can take time. Check for a reopened instance before swapping.
                    if running_pid(executable) is not None:
                        continue
                    rename = ctypes.CDLL('/usr/lib/libSystem.B.dylib', use_errno=True).renamex_np
                    if rename(os.fsencode(staged), os.fsencode(TARGET), 2):  # RENAME_SWAP
                        code = ctypes.get_errno()
                        raise OSError(code, os.strerror(code))
                # The swap leaves the previous signed bundle in the staging directory.
                if staged.exists() and checked_hash(staged, receipt['certificate']) == receipt['old']:
                    staged.rename(folder / 'Previous.app')
                if checked_hash(TARGET, receipt['certificate']) != receipt['new']:
                    raise ValueError('Installed signature differs from the staged build')
            except Exception:
                pending.replace(folder / 'failed.plist')
                raise
            pending.replace(folder / 'installed.plist')


def register_worker():
    queue = UPDATES / 'queue'
    queue.mkdir(exist_ok=True)
    worker = UPDATES / 'apply.py'
    script = Path(__file__).read_bytes()
    if not worker.exists() or worker.read_bytes() != script:
        temporary = UPDATES / 'apply.py.tmp'
        temporary.write_bytes(script)
        temporary.replace(worker)
    directory = Path.home() / 'Library/LaunchAgents'
    directory.mkdir(exist_ok=True)
    agent = directory / (LABEL + '.plist')
    config = {'Label': LABEL, 'QueueDirectories': [str(queue)],
              'ProgramArguments': ['/usr/bin/python3', '-I', '-B', str(worker), '--apply'],
              'StandardErrorPath': str(UPDATES / 'install.log')}
    if not agent.exists():
        with agent.open('xb') as stream:
            plistlib.dump(config, stream)
    elif plist(agent) != config:
        raise ValueError('A different update worker is already registered')
    domain = 'gui/' + str(os.getuid())
    if subprocess.run(['/bin/launchctl', 'print', domain + '/' + LABEL], capture_output=True).returncode:
        subprocess.run(['/bin/launchctl', 'bootstrap', domain, agent], check=True)


def stage(source):
    UPDATES.mkdir(mode=0o700, parents=True, exist_ok=True)
    if UPDATES.stat().st_dev != TARGET.stat().st_dev:
        raise ValueError('The app and its update must be on the same volume')
    with update_lock():
        fingerprint = certificate()
        old, new = (checked_hash(app, fingerprint) for app in (TARGET, source))
        if old == new:
            print('Already installed')
            return
        before, after = info(TARGET), info(source)
        if int(after['CFBundleVersion']) <= int(before['CFBundleVersion']):
            raise ValueError('Expected a newer Slate build')
        for key in ('SlateCredentialServiceCDHash', 'SlateCredentialServiceBundleDigest'):
            if before[key] != after[key]:
                raise ValueError('The frozen credential service changed')
        pending = UPDATES / 'queue/pending.plist'
        if pending.exists():
            prior = plist(pending)
            if prior['new'] != new and int(prior['version']) >= int(after['CFBundleVersion']):
                raise ValueError('A newer or equal update is already queued')
        folder = UPDATES / new
        if not folder.exists():
            with tempfile.TemporaryDirectory(dir=UPDATES) as tmp:
                payload = Path(tmp) / 'payload'
                payload.mkdir()
                subprocess.run(['/usr/bin/ditto', source, payload / 'Slate.app'], check=True)
                if checked_hash(payload / 'Slate.app', fingerprint) != new:
                    raise ValueError('Staged signature mismatch')
                payload.rename(folder)
        elif checked_hash(folder / 'Slate.app', fingerprint) != new:
            raise ValueError('Existing staged bundle differs from the candidate')
        register_worker()
        receipt = {'old': old, 'new': new, 'version': after['CFBundleVersion'], 'certificate': fingerprint}
        temporary = UPDATES / 'pending.tmp'
        temporary.write_bytes(plistlib.dumps(receipt))
        temporary.replace(pending)
        print('Queued Slate', after['CFBundleShortVersionString'])


if __name__ == '__main__':
    os.umask(0o077)
    if sys.argv[1:] == ['--apply']:
        apply()
    elif len(sys.argv) == 2:
        stage(Path(sys.argv[1]).resolve())
    else:
        raise SystemExit('Usage: install-on-quit.py /path/to/Slate.app')
