"""Compare the outside of the posed head with the live contact shapes.

For each camera in changes-r11.html, move a line in from 360 directions.
Measure its first contact with the triangles and the projected colliders.
These support distances describe the outer envelope, not interior gaps
between strands or a moving hand's contact with the detailed upper surface.
"""
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
# Neutral R10 capsule endpoints in bed coordinates, followed by radius.
PREVIOUS = np.array([[314, 54, 19, 314, 73, 19, 42.5],
                     [314, 74, 25, 314, 83, 22, 25]])
VIEWS = [('front', 0, .02), ('side', -1.22, .21), ('oblique', .63, .11),
         ('crown', .25, 1.18), ('back', 2.78, .32)]


def supports(spans, directions):
    a = spans[:, :3] @ directions
    b = spans[:, 3:6] @ directions
    return np.max(np.maximum(a, b) + spans[:, 6, None], axis=0)


def measure(d):
    pos = np.fromfile(d/'position.bin', '<f4').reshape(-1, 3)
    rest = np.fromfile(d/'rest.bin', '<f4').reshape(-1, 3)
    reg = np.fromfile(d/'region.bin', 'u1')[:len(pos)]
    indices = np.fromfile(d/'tri.bin', '<u4')
    # Exclude the collar. A thin rear lock extends below the neckline.
    head = (reg == 0) & ((rest[:, 1] < 95.12) | (rest[:, 2] < -26))
    visible = pos[np.unique(indices[head[indices]])]
    live = np.asarray(json.loads((d/'meta.json').read_text())['head'])
    assert len(visible) > 10000 and live.shape[1] == 7 and np.all(live[:, 6] > 0)
    t = np.deg2rad(np.arange(360))
    circle = np.vstack([np.cos(t), np.sin(t)])
    results = []
    print(f'{len(visible)} vertices, {len(live)} live spans')
    print('Mean absolute error in bed units     R10    Current')
    for label, yaw, pitch in VIEWS:
        c, s = np.cos(yaw), np.sin(yaw)
        h, v = np.cos(pitch), np.sin(pitch)
        # Right and down in the orthographic image, with bed Y down.
        axes = np.array([[c, 0, -s], [s*v, h, c*v]]).T @ circle
        actual = np.maximum.reduce([
            np.max(chunk @ axes, axis=0) for chunk in np.array_split(visible, 32)
        ])
        error = np.stack([np.abs(supports(data, axes) - actual)
                          for data in (PREVIOUS, live)], axis=1)
        old, new = error.mean(0)
        print(f'{label:32s} {old:7.3f} {new:9.3f}')
        assert np.isfinite(error).all() and new < old and error[:, 1].max() < 4.5, label
        results.append(error)
    old, new = np.concatenate(results).mean(0)
    print(f'{"All directions":32s} {old:7.3f} {new:9.3f}')
    assert new < 1.25, 'Unexpected outer clearance'


if __name__ == '__main__':
    with TemporaryDirectory(prefix='undying-head-') as tmp:
        subprocess.run(['node', ROOT/'tools/glb/dump.cjs'], cwd=ROOT,
                       env=dict(os.environ, RIG_STAGE=tmp), check=True)
        measure(Path(tmp))
