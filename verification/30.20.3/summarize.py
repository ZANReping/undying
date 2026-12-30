"""Recompute the per-scenario CPU timings from timings.csv (Python 3.11+).
Usage: python3 summarize.py timings.csv
No render driver, monitor refresh or elapsed wall-clock data is included.
"""
from pathlib import Path
import csv
from itertools import permutations
from statistics import fmean, median
import sys

CASES={'stack':'多体接触','lift':'抬起身体','wrist':'落床后拖腕',
       'split':'双臂分离后拖动','sleeves':'多体接触中换装','floor':'落地后拖腕'}
ENGINES=['wasm','30.20.2','30.20.3']

def compute(path):
    with Path(path).open(encoding='utf-8',newline='') as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==108 and set(r['scenario'] for r in rows)==set(CASES)
    assert sum(int(r['frames']) for r in rows)==12960
    for scenario in CASES:
        group=[r for r in rows if r['scenario']==scenario]
        assert len(group)==18
        for key in ('contacts','pressure','draws','frames','outfit'):
            assert len({r[key] for r in group})==1
        assert all(int(r['frames'])==120 and r['accelerated']=='True' for r in group)
        assert all(abs(float(r['mean'])-float(r['physics'])-float(r['mesh']))<.011 for r in group)
        # Each ordered permutation of the three versions occurs exactly once.
        orders=[]
        for n in range(1,7):
            trial=sorted([r for r in group if int(r['trial'])==n],key=lambda r:int(r['place']))
            assert [int(r['place']) for r in trial]==[1,2,3]
            orders.append(tuple(r['backend'] for r in trial))
        assert set(orders)==set(permutations(ENGINES))
        def values(version,key):
            return [float(r[key]) for r in sorted(group,key=lambda r:int(r['trial'])) if r['backend']==version]
        runs=[values(v,'mean') for v in ENGINES]
        now=runs[-1]
        delta=[100*(fmean(now)/fmean(r)-1) for r in runs[:2]]
        yield dict(scenario=scenario,web_mean_ms=round(fmean(runs[0]),3),
                   previous_mean_ms=round(fmean(runs[1]),3),
                   current_mean_ms=round(fmean(now),3),
                   current_simulation_ms=round(fmean(values(ENGINES[-1],'physics')),3),
                   current_mesh_ms=round(fmean(values(ENGINES[-1],'mesh')),3),
                   current_min_mean_ms=min(now), current_max_mean_ms=max(now),
                   current_median_of_means_ms=round(median(now),3),
                   current_mean_p95_ms=round(fmean(values(ENGINES[-1],'p95')),3),
                   vs_web_percent=round(delta[0],2),vs_previous_percent=round(delta[1],2),
                   faster_than_web_trials=sum(x<y for x,y in zip(now,runs[0])),
                   faster_than_previous_trials=sum(x<y for x,y in zip(now,runs[1])))

if __name__=='__main__':
    if not __debug__:raise RuntimeError('Enable assertions')
    results=list(compute(sys.argv[1]))
    writer=csv.DictWriter(sys.stdout,fieldnames=list(results[0]),lineterminator='\n')
    writer.writeheader()
    writer.writerows(results)
