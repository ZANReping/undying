"""Export a contraction of both palms from the game's actual finger tracks."""
import numpy as np
from rays import local_quats, track


def add_hands(doc, acc, meta, stage, names, space):
    info = meta['grasp']
    count = info['count']
    samples = np.fromfile(stage/'handMotion.bin', '<f8').reshape(2, count, 19, 3, 4)
    time = acc(np.arange(count)/info['fps'], target=None, bounds=True)
    clip = dict(name=info['clip'], samplers=[], channels=[])
    t = np.clip((np.arange(count)-info['fade'])/(count-1-info['fade']), 0, 1)
    fade = 1-t*t*(3-2*t)
    unit = float(space([315., 0., 0.])[0])
    for row, suffix in enumerate(('.R', '.L')):
        key = str(1+row)
        basis = np.diag([1., -1., 1.]) @ np.asarray(info['axes'][key]).T
        raw = samples[row]
        neutral = space(info['neutral'][key])
        offset = raw[..., 3] - raw[0, ..., 3]
        origins = neutral + (offset @ basis.T)*unit
        assert np.max(np.abs(origins[27]-space(info['posed'][key]))) < 3.e-7
        rot = raw[..., :3]
        absolute = basis @ rot @ rot[0].swapaxes(-2, -1) @ basis.T
        i = 0
        for label in ('Index', 'Middle', 'Ring', 'Little', 'Thumb'):
            parent = np.eye(3)
            origin = space(meta['limbs'][key][2])
            parts = ('Base', '', 'Tip') if label == 'Thumb' else (
                'Metacarpal', '', 'Intermediate', 'Tip')
            for part in parts:
                joint = names[label+part+suffix] + 1
                inverse = parent.swapaxes(-2, -1)
                local = inverse @ absolute[:, i]
                track(clip, acc, time, joint, 'rotation', local_quats(local, fade))
                # Reproduce motion of the carpal saddle and the small
                # shift in hinge centres from the curved finger profile.
                # Never use scale channels on a skinned joint.
                v = origins[:, i]-origin
                position = np.einsum('...ij,...j->...i', inverse, v)
                delta = position-position[0]
                if np.max(np.abs(delta)) > 1.e-7:
                    track(clip, acc, time, joint, 'translation',
                          position[0]+delta*fade[:, None])
                parent, origin = absolute[:, i], origins[:, i]
                i += 1
        assert i == origins.shape[1]
    doc['animations'].append(clip)
