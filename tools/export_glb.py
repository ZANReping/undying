"""Build and round-trip the poseable GLB using the current WebGL model."""
import os
import sys
from pathlib import Path
import shutil
import subprocess
import argparse
from tempfile import TemporaryDirectory

SCRIPTS = Path(__file__).resolve().parent / 'glb'
ROOT = SCRIPTS.parents[1]
NAME = '123-Rigged-r29'


def export(destination,closed=False,outfit='sailor',bite=False):
    if outfit not in ('sailor','classic','gym','underwear'):
        raise ValueError('Unsupported outfit')
    base=NAME if outfit=='sailor' else NAME+'-'+outfit
    name=base+('-bite' if bite else '-closed' if closed else '')+'.glb'
    destination.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='undying-rig-') as tmp:
        env = dict(os.environ, RIG_STAGE=tmp, RIG_NAME=name, RIG_OUTFIT=outfit, RIG_LIDS=str(int(closed)), RIG_BITE=str(int(bite)), PYTHONDONTWRITEBYTECODE='1')

        def run(*args):
            subprocess.run(args, cwd=ROOT, env=env, check=True)

        def blender(name):
            run(env.get('BLENDER', 'blender'), '-b', '--factory-startup',
                '--python-exit-code', '1', '-P', SCRIPTS / name)

        run('node', SCRIPTS / 'dump.cjs')
        blender('unwrap.py')
        for script in ['bake.py', 'pad.py', 'pack.py']:
            run(sys.executable, SCRIPTS / script)
        blender('verify.py')
        shutil.copyfile(Path(tmp) / name, destination / name)
    print('Verified', destination / name)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',nargs='?',type=Path,default=ROOT/'dist')
    pose=parser.add_mutually_exclusive_group()
    pose.add_argument('--bite',action='store_true',help='Bake the held clench with a skinned enamel mesh')
    pose.add_argument('--closed',action='store_true',help='Bake closed lids into both geometry and material')
    parser.add_argument('--outfit',choices=('sailor','classic','gym','underwear'),default='sailor',
                        help='Choose the garment to sample, unwrap, skin and verify')
    args=parser.parse_args()
    export(args.output.resolve(),args.closed,args.outfit,args.bite)
