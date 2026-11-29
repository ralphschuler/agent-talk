#!/usr/bin/env python3
"""Build a deterministic, limited public companion archive from the checkout."""
import pathlib
import sys
import tarfile

root = pathlib.Path(__file__).resolve().parent.parent
arguments = sys.argv[1:]
if not arguments or len(arguments) not in (1, 3) or (len(arguments) == 3 and arguments[1] != '--readme'):
    raise SystemExit("Usage: python3 scripts/build-companion.py OUTPUT.tar [--readme README.md]")
output = pathlib.Path(arguments[0])
readme = pathlib.Path(arguments[2]) if len(arguments) == 3 else root / 'distribution/companion' / 'README.md'
files = [(readme, 'README.md')]
files += [(root / 'distribution/companion' / name, name) for name in ('package.json', 'package-lock.json')]
files += [(root / 'LICENSE', 'LICENSE'), (root / 'THIRD_PARTY_NOTICES.md', 'THIRD_PARTY_NOTICES.md')]
files += [(path, str(path.relative_to(root))) for path in sorted((root / 'third_party/licenses').glob('*.txt'))]
files += [(path, str(path.relative_to(root))) for path in sorted((root / 'adapter').glob('*.ts'))]
files += [(root / 'portal' / 'pairing.ts', 'portal/pairing.ts')]
files += [(root / 'src' / (name + '.ts'), 'src/' + name + '.ts') for name in ('auth', 'crypto', 'direct', 'group-protocol', 'protocol', 'validation')]
with tarfile.open(output, mode='w', format=tarfile.USTAR_FORMAT) as tar:
    for path, name in files:
        info = tar.gettarinfo(str(path), arcname=name)
        info.uid = info.gid = info.mtime = 0
        info.mode = 0o644
        info.uname = info.gname = ''
        with path.open('rb') as source:
            tar.addfile(info, source)
