"""Profile a fixed native trajectory. Includes a warm-up; no GPU or UI costs."""
import argparse
import collections
import os
from pathlib import Path
import subprocess
import tempfile
from compare import script,SCENES

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('runner', type=Path)
    p.add_argument('--case', default='stack', choices=sorted(set(name for name,_ in SCENES)))
    p.add_argument('--look', default='sailor')
    p.add_argument('--frames', default=120, type=int)
    p.add_argument('--jitless', action='store_true', help='Use the interpreter as on iOS')
    p.add_argument('--sample', action='store_true', help='Collect a V8 CPU profile; alters timing')
    p.add_argument('--out', type=Path)
    o=p.parse_args()
    source=script('native','frame-cost',{'CASE':o.case, 'LOOK':o.look, 'FRAMES':str(o.frames),'CHECK_KERNELS':'1'})
    args=[o.runner.resolve()]
    env=os.environ.copy()
    if o.jitless:
        args.append('--jitless')
    if o.sample:
        old='\n measure()\n'
        assert source.count(old)==1
        source=source.replace(old,'\n startProfile();measure();endProfile()\n')
        env['SOLVER_PROFILE']='1'
    with tempfile.TemporaryDirectory() as d:
        name=Path(d)/'bench.js'
        name.write_text(source,encoding='utf-8')
        job=subprocess.run([*args,name],env=env,text=True,stderr=subprocess.PIPE)
        if o.out:
            o.out.write_text(job.stderr,encoding='utf-8')
        if job.returncode:
            print(job.stderr[-2400:])
            job.check_returncode()
        if o.sample:
            counts=collections.Counter()
            for record in job.stderr.splitlines():
                sample,_,fn=record.partition(' ')
                if sample.isdecimal():
                    counts[fn.rsplit(' ',1)[0]]+=int(sample)
            print('Inclusive of warm-up. Top sampled leaf functions by CPU time')
            for name,hits in counts.most_common(18):
                print('%5.1f%%  %s'%(hits*100/counts.total(), name))

if __name__=='__main__':
    main()
