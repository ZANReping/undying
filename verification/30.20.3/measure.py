"""Matched CPU measurements for the two releases and the original web kernels.

Python 3.11+, Node.js 22.22.2 x64. Build the two comparison .node modules
against the same Node headers using the commands from native/core/README.md.
Use one compiler and one machine for both. Keep other CPU-heavy jobs stopped.
"""
import argparse
import csv
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

CASES = [('stack', 'sailor'), ('lift', 'gym'), ('wrist', 'tee.denim.none.none'),
         ('split', 'sailor'), ('sleeves', 'storm.gym.none.none'), ('floor', 'sailor')]
# Each pair of versions runs in both orders. All backends spend the same
# number of rounds in first, middle and last place.
ORDER = ('ABC', 'CBA', 'BCA', 'ACB', 'CAB', 'BAC')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('game', type=Path)
    cli.add_argument('previous', type=Path)
    cli.add_argument('current', type=Path)
    cli.add_argument('destination', type=Path)
    args = cli.parse_args()
    sys.path.insert(0, str(args.game.resolve(strict=True) / 'native/core/tests'))
    from compare import script
    modules={'A':args.previous.resolve(strict=True), 'B':args.current.resolve(strict=True)}
    modules['C']=modules['B']
    assert modules['A']!=modules['B'] and all(f.suffix=='.node' for f in modules.values())
    names={'A':'30.20.2', 'B':'30.20.3', 'C':'wasm'}
    node=os.getenv('NODE','node')
    print(subprocess.check_output([node,'--version'],text=True).strip(),flush=True)
    cmd=[node,'-e','process.exitCode=require(process.argv[1]).run(process.argv[2])?0:1']
    fields=('contacts','pressure','draws','scenario','outfit','frames')
    writer=None
    with TemporaryDirectory() as tmp,args.destination.open('x',encoding='utf-8',newline='') as dest:
        programs={mode:Path(tmp)/(mode+'.js') for mode in ('wasm','native')}
        for case,outfit in CASES:
            group=[]
            for mode,path in programs.items():
                config=dict(CASE=case,LOOK=outfit,CHECK_KERNELS='1',FRAMES=120)
                path.write_text(script(mode,'frame-cost',config),encoding='utf8')
            for turn,order in enumerate(ORDER,1):
                for i,key in enumerate(order,1):
                    js=programs['wasm' if key=='C' else 'native']
                    run=subprocess.run([*cmd,modules[key],js],capture_output=True,text=True)
                    if run.returncode:raise RuntimeError(run.stderr[-2000:])
                    result=json.loads(run.stdout.strip().splitlines()[-1])
                    if not result['accelerated'] or result['frames']!=120 or result['scenario']!=case:
                        raise RuntimeError(result)
                    row=dict(trial=turn,place=i,backend=names[key],**result)
                    if writer is None:
                        writer=csv.DictWriter(dest, list(row),lineterminator='\n')
                        writer.writeheader()
                    if group and any(row[k]!=group[0][k] for k in fields):
                        raise RuntimeError(('Scenario drift',group[0],row))
                    group.append(row)
                    writer.writerow(row)
                    dest.flush()
                    print(case,turn,i,names[key],result['mean'],result['p50'],result['p95'],flush=True)
    print('All timing runs complete.')


if __name__=='__main__':
    main()
