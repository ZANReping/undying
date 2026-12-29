"""Retriangulate the folded medial wall of the scan's right thigh.

The original bridge at the inside of the leg doubles back on itself and
contains a narrow, deep pocket. Keep its existing perimeter, including
UV copies. Only this wall is a graph in the longitudinal/depth chart.
"""
from mesh import F, P, arr, np, rid, x, y
from palm import border
from scipy.spatial import Delaunay
from scipy.spatial.distance import cdist


def inside(boundary, points):
    u, v = points.T
    mask = np.zeros(len(points), bool)
    for (a, b), (c, d) in zip(boundary, np.roll(boundary, -1, axis=0)):
        if b == d:
            continue
        mask ^= ((v >= b) != (v >= d)) & (u < a + (v-b)*(c-a)/(d-b))
    return mask


def replace_wall(rows, insert):
    original = np.vstack((F, P))
    zone = (abs(x) < 7.5) & (y >= 316) & (y <= 426)
    omit = (rid[original] == 5).all(1) & zone[original].any(1)
    ring, = border(original[omit])
    boundary = arr[ring, 1:3].astype(float)
    u, v = np.mgrid[311:431:1.69, -26:27:1.93]
    v[::2] += .965
    samples = np.array([u.ravel(), v.ravel()]).T
    samples = samples[inside(boundary, samples)]
    samples = samples[cdist(samples, boundary).min(1) > 2.1]
    chart = np.vstack((boundary, samples))
    triangles = Delaunay(chart).simplices
    triangles = triangles[inside(boundary, chart[triangles].mean(1))]
    # A concave border must retain every original edge, exactly once.
    edges = np.stack((triangles, np.roll(triangles, 1, axis=1)), axis=2)
    edges, counts = np.unique(np.sort(edges.reshape(-1, 2), axis=1), axis=0, return_counts=True)
    expected = {tuple(sorted([i, (i+1) % len(ring)])) for i in range(len(ring))}
    assert counts.max() == 2 and set(map(tuple, edges[counts == 1])) == expected
    assert len(np.unique(triangles)) == len(chart)

    start = len(rows)
    indices = list(ring)
    for h, z in samples:
        axis = np.interp(h, [278, 330, 371, 410, 445], [24, 24, 21.3, 15.2, 18])
        centre = np.interp(h, [280, 340, 410, 455], [-1, 0, 3, -5])
        width = np.interp(h, [310, 343, 370, 395, 418, 439], [24, 22.8, 19.9, 16, 14, 15])
        depth = np.interp(h, [310, 343, 370, 395, 418, 439], [26, 25.6, 22, 18.6, 17.2, 17.6])
        nz = np.clip((z-centre)/depth, -.99, .99)
        nx = np.sqrt(1-nz*nz)
        # The neighbouring scan uses the same ellipse as its seam repair.
        u = min(-.04, -axis + width*nx)
        indices.append(insert([u, h, z, 0, 0, nx, 0, nz], 5))
    # GLB scan stores the reverse of the runtime winding.
    faces = np.array(indices)[triangles[:, ::-1]]
    print('medial wall', len(ring), 'perimeter vertices,', len(faces), 'triangles')
    return np.flatnonzero(omit[:len(F)]), faces, dict(
        wallStart=start, wallEnd=len(rows), omitP=np.flatnonzero(omit[len(F):]).tolist())
