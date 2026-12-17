"""Read-only checkpoint verification, with an optional isolated S015 C.1 rebuild."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RECORD = ROOT / 'docs/architectural-articulation/review-assets.json'
SAVED = ROOT / 'reports/S015-Northern-Cluster-C1'
WORK = ROOT / 'tmp/s015-c1'
MODEL = 'S015-C1-Coordination.glb'


def digest(path):
    data = path.read_bytes()
    if path.suffix in ('.md', '.txt', '.json'):
        data = data.replace(b'\r\n', b'\n')
    return hashlib.sha256(data).hexdigest()


def verify():
    entries = json.loads(RECORD.read_bytes())
    for name, fingerprint in entries.items():
        path = ROOT / name
        if digest(path) != fingerprint:
            raise ValueError(f'Checkpoint mismatch in {name}')
        if path.suffix == '.zip':
            with zipfile.ZipFile(path) as archive:
                bad = archive.testzip()
                if bad:
                    raise ValueError(f'Bad member {bad} in {name}')
    brief = RECORD.with_name('Design-7-Architectural-Brief.md')
    if brief.read_bytes() != brief.with_suffix('.txt').read_bytes():
        raise ValueError('Brief reading copy differs')
    print(f'Checked {len(entries)} checkpoint files and matching brief copies', flush=True)


def run(path, *args):
    print(f'Running {path.name}', flush=True)
    subprocess.run([sys.executable, '-B', str(path), *args], cwd=ROOT, check=True)


def rebuild():
    # The old worktree holds irreplaceable working files under tmp. Only run
    # in a clean checkout. Never deserialize another checkout's caches.
    scratch = ROOT / 'tmp'
    for name in ('s015-c1', 's015-coordination', 's015-middle', 's015-stair-review',
                 's015-1', 's015-section'):
        if (scratch / name).exists():
            raise FileExistsError(f'Use a fresh checkout for generation. Already present: {scratch / name}')
    (scratch / 's015-1').mkdir(parents=True)
    figures = scratch / 's015-section/input/refs/Figures'
    figures.mkdir(parents=True)
    for file in (ROOT / 'fixtures/architectural-articulation/s015').glob('*.pdf'):
        shutil.copyfile(file, figures / file.name)
    WORK.mkdir()
    # This snapshot also supports the optional native InDesign verification.
    protected = {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest()
                 for name in json.loads(RECORD.read_bytes())}
    (WORK / 'protected.json').write_text(json.dumps(protected, indent=2), encoding='utf8')
    os.environ['PYTHONUTF8'] = '1'
    os.environ['OPENBLAS_NUM_THREADS'] = '2'
    run(HERE.parent / 's015-coordination/geometry.py', 'prepare')
    run(HERE.parent / 's015-coordination/measure.py')
    run(HERE.parent / 's015-middle/trial.py')
    for stage in ('cmodel', 'scene6', 'details', 'audit6', 'reach',
                  'boards', 'technical', 'publish', 'comparison'):
        run(HERE / (stage + '.py'))
    out = WORK / 'review'
    if digest(out / MODEL) != digest(SAVED / MODEL):
        raise ValueError('Regenerated GLB differs from the saved coordination model')
    for image in (SAVED / 'Sheets').glob('*.png'):
        if digest(image) != digest(out / 'Sheets' / image.name):
            raise ValueError(f'Regenerated print differs from the saved board: {image.name}')
    run(HERE / 'section_visibility.py', str(out))
    for check in ('validate.mjs', 'single.mjs'):
        subprocess.run(['node', str(HERE / check)], cwd=ROOT, check=True)
    verify()
    print(f'Rebuilt and checked {out}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--rebuild', action='store_true', help='Build C.1 in a fresh Windows checkout')
    args = parser.parse_args()
    verify()
    run(HERE / 'test_section_visibility.py', '-v')
    if args.rebuild:
        rebuild()
