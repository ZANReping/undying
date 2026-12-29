"""Transport a metatarsal's moving pivot with the corresponding midfoot.

The parent control retains the common toe pose. Its local axes match
the neutral export. Transfer the small motion of each TMT in that frame
before evaluating MTP flexion and the interphalangeal channels.
"""
import numpy as np
from scipy.spatial.transform import Rotation


def track(clip, acc, time, joint, path, values):
    clip['channels'].append(dict(sampler=len(clip['samplers']),
        target=dict(node=joint, path=path)))
    clip['samplers'].append(dict(input=time, output=acc(values, target=None),
        interpolation='LINEAR'))


def local_quats(rotations, fade=None):
    assert np.allclose(np.linalg.det(rotations), 1., atol=1.e-9)
    rot = Rotation.from_matrix(rotations).as_rotvec()
    assert np.max(np.abs(rot[0])) < 1.e-7
    if fade is not None:
        rot *= fade[:, None]
    else:
        assert np.max(np.abs(rot[-1])) < 1.e-7
    quats = Rotation.from_rotvec(rot).as_quat()
    quats[[0, -1]] = [0., 0., 0., 1.]
    assert np.min((quats[:-1]*quats[1:]).sum(1)) > .94
    return quats


def metatarsal(clip, acc, time, node, axes, samples, metatarsals, index,
               space, root, parent, fade=None):
    """Add TMT channels and return the global rotation and posed base."""
    base = space(metatarsals[index])
    at = space(np.mean(metatarsals, axis=0))
    unit = float(space([315., 0., 0.])[0])
    absolute = axes @ samples[:, :, :3]
    local = absolute @ absolute[0].T
    quats = local_quats(local, fade)
    track(clip, acc, time, node, 'rotation', quats)
    shift = (samples[:, :, 3] - samples[0, :, 3]) @ axes.T * unit
    # Return the physical pose for verification. Apply the loop
    # transition only to the animation channels being written.
    origin = root + np.einsum('...ij,...j->...i', parent, base - at + shift)
    if fade is not None:
        shift *= fade[:, None]
    assert np.max(np.abs(shift[[0, -1]])) < 1.e-7
    track(clip, acc, time, node, 'translation', base - at + shift)
    return parent @ local, origin
