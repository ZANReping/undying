"""Keep folded scan surfaces from painting over one another during baking."""
import heapq

import numpy as np


def intersections(uv):
    """Find pairs with positive-area intersections, allowing shared edges."""
    # Group 2D bounds in a 12 px grid. Generate pairs in each occupied cell
    # using the lower triangle of its adjacency matrix, then drop duplicates.
    a, b = uv.min(axis=1), uv.max(axis=1)
    lo, hi = (np.floor(t / 12).astype(np.int64) for t in (a, b))
    width, height = (hi - lo + 1).T
    count = width * height
    face = np.repeat(np.arange(len(count)), count)
    offset = np.arange(len(face)) - np.repeat(count.cumsum() - count, count)
    col = lo[face, 0] + offset % width[face]
    row = lo[face, 1] + offset // width[face]
    cell = col + (hi[:, 0].max() + 1) * row
    order = cell.argsort()
    face = face[order]
    _, start, size = np.unique(cell[order], return_index=True, return_counts=True)
    counts = size * (size - 1) // 2
    first = np.repeat(start, counts)
    k = np.arange(len(first)) - np.repeat(counts.cumsum() - counts, counts)
    y = ((1 + np.sqrt(1 + 8 * k)) / 2).astype(np.int64)
    x = k - y * (y - 1) // 2
    i, j = face[first + x], face[first + y]
    left, right = np.minimum(i, j), np.maximum(i, j)
    live = ((b[left] - a[right] > 1e-5) & (b[right] - a[left] > 1e-5)).all(axis=1)
    pairs = np.unique(left[live] * len(uv) + right[live])
    i, j = np.divmod(pairs, len(uv))

    # A separating line, if one exists, is parallel to an edge of one of
    # the two triangles. Test all six inward facing half planes.
    p = uv[:, 1] - uv[:, 0]
    q = uv[:, 2] - uv[:, 0]
    sign = np.sign(p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0])
    edge = np.roll(uv, -1, axis=1) - uv
    normal = edge[:, :, ::-1] * [-1, 1] * sign[:, None, None]
    for _ in range(2):
        for e in range(3):
            dot = ((uv[j] - uv[i, e, None, :]) * normal[i, e, None, :]).sum(axis=2)
            keep = dot.max(axis=1) > 1e-6
            i, j = i[keep], j[keep]
        i, j = j, i
    return i, j


def split_faces(i, j, area):
    """Greedy vertex cover. Prefer smaller triangles when degrees tie."""
    edges = {}
    for a, b in zip(i.tolist(), j.tolist()):
        edges.setdefault(a, set()).add(b)
        edges.setdefault(b, set()).add(a)
    queue = [(-len(group), area[t], t) for t, group in edges.items()]
    heapq.heapify(queue)
    selected = []
    while queue:
        degree, _, t = heapq.heappop(queue)
        if not edges[t] or len(edges[t]) != -degree:
            continue
        selected.append(t)
        for other in edges[t]:
            edges[other].remove(t)
            if edges[other]:
                heapq.heappush(queue, (-len(edges[other]), area[other], other))
        edges[t].clear()
    return np.array(sorted(selected), dtype=np.int64)


def disjoint_atlas(uv, xyz, flags):
    """Give unresolved folds separate padded UVs without modifying geometry."""
    pixels = uv.astype(np.float64) * 4096
    i, j = intersections(pixels)
    if not len(i):
        return uv
    norm = lambda t: np.linalg.norm(t, axis=-1)
    area = norm(np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0]))
    faces = split_faces(i, j, area)
    tri = xyz[faces].astype(np.float64)
    # Map the longest edge horizontally. Leave room for a texel even
    # when an original triangle is thinner than a single pixel.
    row = np.arange(len(tri))
    base = np.argmax(norm(tri - np.roll(tri, -1, axis=1)), axis=1)
    origin = tri[row, base]
    edge = tri[row, (base + 1) % 3] - origin
    tip = tri[row, (base + 2) % 3] - origin
    length = np.maximum(norm(edge), 1e-8)
    axis = edge / length[:, None]
    along = np.clip((tip * axis).sum(axis=1) / length, .05, .95)
    density = np.array([4.3, 8.2, 7.4, 8.8])[flags[faces]]
    width = np.ceil(np.maximum(length * density, 4)).astype(int)
    height = np.ceil(np.maximum(norm(np.cross(axis, tip)) * density, 3)).astype(int)
    charts = np.zeros((len(faces), 3, 2))
    charts[row, (base + 1) % 3, 0] = width
    charts[row, (base + 2) % 3, 0] = along * width
    charts[row, (base + 2) % 3, 1] = height
    # Shelf pack into the top of the atlas with an eight pixel gutter.
    x = y = 8
    dy = 0
    for t in np.argsort(-height, kind='stable'):
        if x + width[t] > 4087:
            x, y, dy = 8, y + dy + 8, 0
        charts[t] += [x + .5, y + .5]
        x += width[t] + 8
        dy = max(dy, height[t])
    top = y + dy + 8
    assert top < 4088 and charts.max() <= 4088
    pixels[:, :, 1] = top + (pixels[:, :, 1] - 8) * ((4088 - top) / 4080)
    pixels[faces] = charts
    result = pixels.astype(np.float32)
    remaining, _ = intersections(result.astype(np.float64))
    print('UV pairs', len(i), 'relocated faces', len(faces), 'remaining pairs', len(remaining))
    assert not len(remaining)
    return result / 4096
