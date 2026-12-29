"""Export a sampled free ankle under load, not a canned joint swing."""
import numpy as np
from rays import metatarsal, local_quats, track


def limb_bases(points, rolls):
    # The right foot's local +U is outwards, +V follows the shin
    # or instep and +W runs away from the bed. Flip Y in GLB space.
    forward = np.diff(points, axis=1)
    lengths = np.linalg.norm(forward, axis=-1)
    assert np.allclose(lengths, lengths[0], atol=1e-6, rtol=0)
    forward /= lengths[..., None]
    right = np.cross(forward, [0., 0., 1.])
    right /= np.linalg.norm(right, axis=-1, keepdims=True)
    up = np.cross(right, forward)
    c, s = np.cos(rolls[..., None]), np.sin(rolls[..., None])
    basis = np.stack((-c*right-s*up, forward, c*up-s*right), axis=-1)
    basis[..., 1, :] *= -1.
    assert np.allclose(np.linalg.det(basis), 1.)
    return basis


def add_ankle(doc, acc, meta, directory, names, space):
    info = meta['lift']
    frames, fade = info['frames'], info['fade']
    n = len(frames)
    time = acc(np.arange(n)/info['fps'], target=None, bounds=True)
    clip = dict(name=info['clip'], samplers=[], channels=[])
    poses = np.array([frame['points'] for frame in frames])
    basis = limb_bases(poses, np.array([f['rolls'] for f in frames]))
    ankle = basis[:, 2]
    start = np.diag([1., -1., 1.]) @ np.array(meta['gestures']['axes']['5']).T
    assert np.allclose(ankle[0], start, atol=1.e-10)
    tips = np.fromfile(directory/'ankleMotion.bin', '<f8').reshape(n, 15, 3, 4)
    global_toes = ankle[:, None] @ (np.eye(3) + tips[..., :3])
    unit = np.linalg.norm(space([314., 300., 1.])-space([314., 300., 0.]))
    assert np.allclose(poses[:, 0], poses[0, 0])
    errors = []
    arches = np.fromfile(directory/'ankleRays.bin', '<f8').reshape(n, 5, 3, 4)
    blend = np.ones(n)
    f = np.linspace(0., 1., n-fade)
    blend[fade:] = 1.-f*f*(3.-2.*f)

    def channel(label, parent, total):
        # The neutral mesh is already posed. Only rotate away from its
        # sampled basis, removing the parent rotation each time.
        local = parent.swapaxes(-2, -1) @ total
        quats = local_quats(local, blend)
        track(clip, acc, time, names[label+'.R']+1, 'rotation', quats)

    parent = np.eye(3)
    position = np.broadcast_to(space(poses[0, 0]), (n, 3)).astype(float)
    for j, label in enumerate(['Thigh', 'Shin', 'Foot']):
        total = basis[:, j] @ basis[0, j].T
        channel(label, parent, total)
        parent = total
        position += total @ (space(poses[0, j+1]) - space(poses[0, j]))
        errors.extend(np.linalg.norm(position-space(poses[:, j+1]), axis=1))
    for toe, ray in enumerate(meta['toeJoints']['5']):
        prefix = 'Hallux' if toe == 0 else 'Toe'+str(toe+1)
        parts = ['', 'Tip'] if toe == 0 else ['', 'Intermediate', 'Tip']
        tmt = meta['metatarsals']['5']
        root = space(poses[:, 2]) + parent @ (space(np.mean(tmt, axis=0)) - space(poses[0, 2]))
        upper, pivot = metatarsal(clip, acc, time, names[prefix+'Metatarsal.R']+1, start,
            arches[:, toe], tmt, toe, space, root, parent, blend)
        position = pivot + upper @ (space(ray[0]) - space(tmt[toe]))
        origin = np.array([f['tips'][toe][0] for f in frames])
        expected = space(poses[:, 2]) + np.einsum('nij,nj->ni', ankle, origin)*unit
        errors.extend(np.linalg.norm(position-expected, axis=1))
        for j, part in enumerate(parts):
            q = global_toes[:, 3*toe+j]
            total = q @ q[0].T
            channel(prefix+part, upper, total)
            upper = total
            position += total @ (space(ray[j+1])-space(ray[j]))
            tip = np.array([f['tips'][toe][j+1] for f in frames])
            expected = space(poses[:, 2]) + np.einsum('nij,nj->ni', ankle, tip)*unit
            errors.extend(np.linalg.norm(position-expected, axis=1))
    assert max(errors) < 1.e-6, max(errors)
    assert len(clip['channels']) == 27
    print(info['clip'], n, 'frames, maximum joint error', max(errors), flush=True)
    doc['animations'].append(clip)
