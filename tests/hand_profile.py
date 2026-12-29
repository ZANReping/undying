"""Compare the posed hand cross sections with the original in-game scan.

Both surfaces are in the same height scale, with the wrists aligned. This
measures thickness and width, not texture or the accuracy of a whole pose.
Run from the project directory with python3 tests/hand_profile.py.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from mesh import F, arr, rid


def scan_rays(part):
    """Intersect a ray with the closest side of a finger in the scan."""
    wrist = np.array([-68 if part == 1 else 68, 294, 0])
    faces = F[(rid[F] == part).all(axis=1)]
    triangles = arr[faces, :3] - wrist
    triangles = triangles[triangles[:, :, 1].min(axis=1) > 4]
    a = triangles[:, 0]
    ab, ac = triangles[:, 1] - a, triangles[:, 2] - a
    n = np.cross(ab, ac)
    norm2 = np.einsum('ij,ij->i', n, n)
    u, v = np.cross(ac, n), np.cross(n, ab)

    def cast(center, direction):
        def dot(x, y):
            return np.einsum('ij,ij->i', x, y)

        den = np.einsum('ij,j->i', n, direction)
        offset = a - center
        t = np.divide(dot(n, offset), den, where=np.abs(den) > 1.e-8, out=np.zeros_like(den))
        contact = t[:, None]*direction - offset
        x, y = dot(contact, u), dot(contact, v)
        # Merged patches between digits can return the far side of
        # an adjacent finger. Ignore rays longer than a digit diameter.
        valid = (t > 0) & (t < 5.5) & (x >= 0) & (y >= 0) & (x+y <= norm2)
        return t[valid].min() if valid.any() else None

    return cast


def profile(stage):
    meta = json.loads((stage / 'meta.json').read_text())
    digits = np.fromfile(stage / 'meta.bin', '<f4').reshape(-1, 7)
    vertex = np.fromfile(stage / 'position.bin', '<f4').reshape(-1, 3)
    regions = np.fromfile(stage / 'region.bin', 'u1')
    index = meta['handStart'] + np.arange(len(digits))
    scale = np.ptp(arr[:, 1]) / np.ptp(vertex[:, 1])
    all_errors = []
    total = 0
    for part in (1, 2):
        cast = scan_rays(part)
        origin = np.asarray(meta['limbs'][str(part)][2])
        points = (vertex[index] - origin) * scale
        for finger, spec in enumerate(meta['bones']):
            length = sum(spec[5])
            select = (regions[index] == part) & (digits[:, 0] == finger)
            errors, tips, radii = [], [], []
            count = 0
            for h in np.unique(digits[select, 1]):
                # Exclude the moving web and cap, where a ray is not
                # guaranteed to meet the corresponding surface twice.
                if not .19 <= h/length < .93:
                    continue
                ring = select & (digits[:, 1] == h)
                local = digits[ring, 2:4]
                # Recover the two transported axes from the posed
                # vertices, including wrist roll and finger flexion.
                chart = np.column_stack((local, np.ones(len(local))))
                frame = np.linalg.lstsq(chart, points[ring], rcond=None)[0]
                for axis in (0, 1):
                    count += 1
                    direction = frame[axis] / np.linalg.norm(frame[axis])
                    minus, plus = [cast(frame[2], d) for d in (-direction, direction)]
                    if minus is None or plus is None:
                        continue
                    actual = np.ptp(local[:, axis]) * .5
                    reference = (minus + plus)*.5
                    radii.append(reference)
                    error = abs(reference - actual)
                    errors.append(error)
                    if h/length >= .75:
                        tips.append(error)
            name = ['Index', 'Middle', 'Ring', 'Little', 'Thumb'][finger]
            side = 'R' if part == 1 else 'L'
            assert errors and tips, (side, name, 'no valid reference samples')
            mean, tip = np.mean(errors), np.mean(tips)
            print(f'{side} {name:7s} {len(errors):2d}/{count:2d}   {mean:6.3f}    {tip:6.3f}')
            assert np.isfinite(mean) and np.isfinite(tip)
            # A mesh no longer following the scan can appear to fit if
            # only a small number of rays happen to hit the fingers.
            assert len(errors) >= .8*count, (side, name, 'lost reference coverage')
            assert mean < .12*np.mean(radii), (side, name, 'unexpected finger size', mean)
            total += count
            all_errors.extend(errors)
    print(f'Both hands {len(all_errors)}/{total}   {np.mean(all_errors):.3f}')


if __name__ == '__main__':
    print('Digit      Samples   Mean    Distal   (absolute radius error in scan units)')
    with TemporaryDirectory(prefix='undying-hand-') as tmp:
        subprocess.run(['node', ROOT / 'tools/glb/dump.cjs'], cwd=ROOT,
                       env=dict(os.environ, RIG_STAGE=tmp), check=True)
        profile(Path(tmp))
