"""Measure both medial arches and hallux profiles on the actual runtime mesh.

The tilted last and cut positions are in rig units. These bounds describe
this character's proportions and are not anatomical reference values.
"""
from pathlib import Path
import json
import sys
import numpy as np

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'tools'))
from plantar import frame, unpack, arr, rid, F

source = (root / 'refinements.js').read_text()
data = json.loads(source.split('const scanRefinement=')[-1].rstrip(' ;\n'))


def decode(key, dtype):
    return np.frombuffer(unpack(data[key]), dtype)


mesh = np.r_[arr, decode('add', '<f4').reshape(-1, 8)]
region = np.r_[rid, decode('regions', 'u1')]
faces = np.r_[np.delete(F, decode('omit', '<u4'), 0),
              decode('tri', '<u4').reshape(-1, 3)]


def profile(side):
    p = frame(mesh, side)
    tri = faces[((region == side) & (mesh[:, 1] > 534))[faces].all(1)]
    start = p[tri].reshape(-1, 3)
    end = p[tri[:, [1, 2, 0]]].reshape(-1, 3)

    def cut(position, slope=0):
        # Every shared edge crosses the plane in two orientations.
        a = start[:, 1] + slope * start[:, 0]
        b = end[:, 1] + slope * end[:, 0]
        crossing = (a <= position) & (b > position)
        t = (position - a[crossing]) / (b[crossing] - a[crossing])
        return (start[crossing] * (1 - t[:, None]) + end[crossing] * t[:, None]).T

    # Remove the small bind-frame height offset between the feet.
    heel = cut(-30)[2].min()
    instep = []
    for station in range(-24, 1, 2):
        u, _, z = cut(station)
        instep.append(z[u < -3].min() - heel)
    peak = max(instep)
    assert 6.8 < peak < 8.2 and 3 <= np.argmax(instep) <= 6, instep
    assert max(abs(np.diff(instep))) < 2.2, instep
    assert instep[0] < 3.3 and instep[-1] < 1.4, instep
    assert max(np.diff(instep[np.argmax(instep):])) < .21, instep

    widths, heights = [], []
    for station in range(11, 20):
        u, _, z = cut(station + 2.935, .034)
        medial = u < -5.95
        widths.append(np.ptp(u[medial]))
        heights.append(np.ptp(z[medial]))
    ratios = np.array(heights) / widths
    assert .78 < ratios.min() < ratios.max() < 1.02, ratios
    assert max(abs(np.diff(heights))) < .62, heights
    print(f'Foot {side} inner arch peak {peak:.3f}, hallux at station 18 '
          f'{widths[-2]:.3f} × {heights[-2]:.3f}, H/W {ratios[-2]:.3f}')
    return np.array(instep), np.array(heights)


if __name__ == '__main__':
    right, left = profile(5), profile(6)
    for a, b in zip(right, left):
        assert max(abs(a - b)) < .39, a - b
    print('OK  both arch transitions, hallux thickness and mirrored profiles')
