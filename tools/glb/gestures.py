"""Transfer sampled toe rotations from the two ankle frames to glTF.

The rest mesh is already posed. Subtract its orientation in each phalanx
frame and cancel the parent's rotation before converting to quaternions.
The three clips therefore share an identity first and last frame.
"""
import numpy as np
from rays import metatarsal, local_quats, track


def add_gestures(doc, acc, meta, stage, names, space):
    info = meta['gestures']
    count, keys = info['count'], info['clips']
    samples = np.fromfile(stage/'toeMotion.bin', '<f8')
    matrices = samples.reshape(2, len(keys), count, 15, 3, 4)
    rotations = matrices[..., :3] + np.eye(3)
    arches = np.fromfile(stage/'toeRays.bin', '<f8').reshape(2, len(keys), count, 5, 3, 4)
    time = acc(np.arange(count) / info['fps'], target=None, bounds=True)
    doc['animations'] = []
    for index, name in enumerate(keys):
        clip = dict(name=name, samplers=[], channels=[])
        for leg, suffix in enumerate(('.R', '.L')):
            key = str(5 + leg)
            # Reflect the game Y axis as in skin.space(). Conjugating
            # by the full basis automatically handles left/right parity.
            axis = np.diag([1., -1., 1.]) @ np.asarray(info['axes'][key]).T
            assert np.allclose(axis.T @ axis, np.eye(3), atol=1e-10)
            raw = rotations[leg, index]
            relative = axis @ raw @ raw[0].swapaxes(-2, -1) @ axis.T
            neutral = meta['toeJoints'][key]
            expected = info['posed'][key][index]
            for toe, ray in enumerate(neutral):
                root = 'Hallux' if toe == 0 else 'Toe' + str(toe + 1)
                parts = ['', 'Tip'] if toe == 0 else ['', 'Intermediate', 'Tip']
                tmt = meta['metatarsals'][key]
                parent, pivot = metatarsal(clip, acc, time,
                    names[root + 'Metatarsal' + suffix] + 1, axis, arches[leg, index, :, toe],
                    tmt, toe, space, space(np.mean(tmt, axis=0)), np.eye(3))
                position = pivot[24] + parent[24] @ (space(ray[0]) - space(tmt[toe]))
                assert np.linalg.norm(position - space(expected[toe][0])) < 1.e-6
                for j, part in enumerate(parts):
                    total = relative[:, 3 * toe + j]
                    local = parent.swapaxes(-2, -1) @ total
                    parent = total
                    quats = local_quats(local)
                    assert np.min((quats[:-1] * quats[1:]).sum(1)) > .99
                    track(clip, acc, time, names[root + part + suffix] + 1, 'rotation', quats)
                    # Forward kinematics must recover every measured tip,
                    # including the endpoint with no child node in glTF.
                    position += total[24] @ (space(ray[j+1]) - space(ray[j]))
                    assert np.linalg.norm(position - space(expected[toe][j+1])) < 1e-6
        assert len(clip['channels']) == 48
        doc['animations'].append(clip)
