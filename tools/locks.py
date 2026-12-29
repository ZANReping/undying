"""Split the UV scan at its original hair borders and close the skull.
Run python3 tools/locks.py, then node tools/comb.cjs. No model downloads.
"""
import base64
from collections import defaultdict
from io import BytesIO
import json

import numpy as np
from PIL import Image
from scipy import sparse
from scipy.ndimage import gaussian_filter1d
from scipy.sparse.csgraph import connected_components, dijkstra

from compact import pack, unpack
from mesh import arr, rid, root, F, asset


def head_scan():
    data = json.loads((root/'refinements.js').read_text().split('const scanRefinement=', 1)[1].rstrip(';\n'))
    read = lambda key, dtype: np.frombuffer(unpack(data[key]), dtype)
    v = np.vstack((arr, read('add', '<f4').reshape(-1, 8)))
    regions = np.r_[rid, read('regions', 'u1')]
    tris = np.vstack((np.delete(F, read('omit', '<u4'), axis=0), read('tri', '<u4').reshape(-1, 3)))
    return v, np.flatnonzero(regions == 0), tris[(regions[tris] == 0).all(1)], data['faceEnd']


def layers(v, tris):
    # Never weld across a UV island before classifying the material.
    # Skin and silver fibres have separate atlas islands even when they
    # occupy exactly the same rest position at the former seam.
    a, b = tris.ravel(), np.roll(tris, 1, axis=1).ravel()
    graph = sparse.coo_matrix((np.ones(len(a)), (a,b)), shape=(len(v),len(v)))
    _, island = connected_components(graph, directed=False)
    image = np.asarray(Image.open(BytesIO(base64.b64decode(asset['color']))))
    h, w = image.shape[:2]
    uv = v[:,3:5]
    rgb = image[(uv[:,1]*h).astype(int).clip(0,h-1), (uv[:,0]*w).astype(int).clip(0,w-1)]
    warm = rgb[:,0].astype(float)-rgb[:,2]
    score = np.bincount(island, weights=warm) / np.bincount(island)
    candidate = (score[island] < 9) & (v[:,1] < 98)
    # Keep the collar, including the dark underside at the back.
    top = np.full(len(score), 200.)
    np.minimum.at(top, island, v[:,1])
    locks = candidate & (top[island] < 94)
    mobile = np.zeros(len(v), dtype=bool)
    mobile[np.unique(tris[locks[tris].all(1)])] = True
    assert not np.any(mobile[tris].any(1) != mobile[tris].all(1))
    return mobile


def rings(tri):
    # Cancel interior half-edges after welding within the skin layer.
    links = defaultdict(list)
    for a,b,c in tri:
        for u,v in ((a,b),(b,c),(c,a)):
            if u in links[v]:
                links[v].remove(u)
            else:
                links[u].append(v)
    edges = {i:adj for i,adj in links.items() if adj}
    loops = []
    while edges:
        cur = next(iter(edges))
        cycle = []
        while cur not in cycle:
            cycle.append(cur)
            nxt = edges[cur].pop()
            if not edges[cur]:
                del edges[cur]
            cur = nxt
        k = cycle.index(cur)
        if k:
            for a,b in zip(cycle[:k], cycle[1:]):
                edges.setdefault(a, []).append(b)
        if len(cycle)-k > 2:
            loops.append(np.array(cycle[k:]))
    return sorted(loops, key=len, reverse=True)


def normalized(values):
    return values / np.maximum(1.e-9, np.linalg.norm(values, axis=-1, keepdims=True))


def loft(points, lower):
    """Stitch a smooth dome to the complete measured skin rim.

    Parameterise in orbital coordinates. A nonuniform rim retains the
    different front and rear heights of the temples and ear recesses.
    Tangential relaxation spaces out the narrow triangles under the old
    parting. Since the last loop is the existing skin there is no hidden
    overlapping ball, and no new seam when the head is tilted.
    """
    xyz, faces = [], []
    def add(rows):
        begin = len(points)+len(xyz)
        xyz.extend(rows)
        return np.arange(begin, begin+len(rows))
    def stitch(a, b, u, v):
        i = j = 0
        while i < len(a) or j < len(b):
            k,l = i%len(a),j%len(b)
            if j == len(b) or (i < len(a) and u[i+1] <= v[j+1]):
                faces.append((a[(i+1)%len(a)],a[k],b[l]))
                i += 1
            else:
                faces.append((a[k],b[l],b[(j+1)%len(b)]))
                j += 1
    borders = rings(lower)
    edge = borders[0]
    assert len(edge)>350 and points[edge,1].max()<67
    center = np.array([.46,44.3,2.75])
    axes = np.array([32.52,38.45,36.48])
    x,y,z = ((points[edge]-center)/axes).T
    theta = np.arctan2(np.hypot(x,z),-y)
    phi = -np.unwrap(np.arctan2(x,z))
    assert 6 < phi[-1]-phi[0] < 6.36
    tau = np.pi*2
    parameter = np.arange(len(edge))/len(edge)
    def smooth(v,k):
        return gaussian_filter1d(v,k,mode='wrap')
    azimuth = smooth(phi-parameter*tau,2.8) + parameter*tau
    azimuth = .88*azimuth + .12*(phi[0]+parameter*tau)
    radial = smooth(theta, 5.8)
    def surface(az,pitch):
        return center + axes*np.stack((-np.sin(az)*np.sin(pitch), -np.cos(pitch),
                                         np.cos(az)*np.sin(pitch)), axis=-1)
    values = (azimuth-azimuth[0])/tau
    assert np.all(np.diff(values)>0)
    rim = surface(azimuth,radial)
    # Propagate corrections down the back of the head but keep the
    # expression, helix of each ear and the lower neck intact.
    a,b = lower.ravel(),np.roll(lower,1,axis=1).ravel()
    graph = sparse.csr_matrix((np.ones(len(a)),(a,b)),shape=(len(points),len(points)))
    graph = graph.maximum(graph.T)
    i,j = graph.nonzero()
    graph.data[:] = np.linalg.norm(points[i]-points[j],axis=1)
    dist = dijkstra(graph,indices=edge,min_only=True,limit=18)
    graph.data[:] = 1
    graph = sparse.diags(1/np.maximum(1,graph.sum(1).A1)) @ graph
    p = points.copy()
    fade = np.clip(1-dist/13,0,1)
    for _ in range(19):
        p += .43 * fade[:,None] * (graph @ p - p)
        p[edge] = rim
    # Restore local volume after relaxation. Suppress ridges from the
    # former interface with the bangs without disturbing the eyebrows.
    target = normalized((p-center)/axes)*axes + center
    p += fade[:,None]**1.8*(target-p)
    p[edge] = rim
    u = rim_u = np.r_[values,1.]
    previous = edge
    for j in range(1,32):
        r = 1 - j/32
        count = round(124*np.sin(r*1.51))+3+(32 if j==1 else 0)
        v = np.linspace(0.,1.,count+1)
        az = azimuth[0]+tau*v[:-1]
        h = np.interp(v[:-1],rim_u,np.r_[radial,radial[0]])
        pitch = r*(1.57+(h-1.57)*r**1.25)
        new = add(surface(az,pitch))
        stitch(previous,new,u,v)
        previous,u = new,v
    peak = add([center-[0,axes[1],0]])
    stitch(previous,peak,u,[0,1.01])
    # A one-point closing loop needs no edge of its own.
    faces.pop()
    # The ears, outer brow and a few fine flyaways have small contacts
    # with their own short boundary loops. Leave the neck opening alone.
    for loop in borders[1:]:
        if p[loop,1].min()>90:
            continue
        m = add([np.mean(p[loop],axis=0)])[0]
        for i,j in zip(loop,np.roll(loop,-1)):
            faces.append((j,i,m))
    p = np.vstack((p,xyz))
    faces = np.array(faces)
    # Relax across the newly joined rim. A hard row constraint would
    # leave the small triangles formerly between two locks folded over.
    # On the lower occiput fair out the old points of the bob, fading
    # before the ear cartilage and the first cervical section.
    back = np.clip((-points[:,2]-4)/9,0,1)*np.clip((85-points[:,1])/10,0,1)
    back *= np.clip((points[:,1]-58)/6,0,1)
    weight = np.r_[np.maximum(fade,back*.38),np.ones(len(p)-len(points))]
    hold = np.r_[fade,np.ones(len(p)-len(points))]
    hold[len(points)+len(xyz)-len(borders)+2:] = 0.
    full = np.vstack((lower,faces))
    graph = sparse.csr_matrix((np.ones(full.size),(full.ravel(),np.roll(full,1,axis=1).ravel())),
                              shape=(len(p),len(p)))
    graph = graph.maximum(graph.T)
    graph.data[:] = 1
    graph = sparse.diags(1/np.maximum(1,graph.sum(1).A1)) @ graph
    for step in range(228):
        p += (.55 * weight if step < 64 else .55 * weight * (hold > .45))[:,None] * (graph @ p-p)
        target = normalized((p-center)/axes)*axes + center
        p += .62 * hold[:,None]**3*(target-p)
    return p, faces, np.maximum(fade,back)


def split(v,head,tris,end):
    mobile = layers(v,tris)
    skin = tris[~mobile[tris[:,0]]]
    ids = np.unique(skin)
    points, first, inv = np.unique(v[ids,:3].astype(float),axis=0,return_index=True,return_inverse=True)
    inv = inv.ravel()
    weld = np.zeros(len(v),int)
    weld[ids] = inv
    lower = weld[skin]
    p, cap, fade = loft(points,lower)
    surface = np.vstack((lower,cap))
    loops = rings(surface)
    assert len(loops)==1 and p[loops[0],1].min()>95
    # Scan data uses the opposite winding in the downwards Y chart.
    a,b,c = p[surface].transpose(1,0,2)
    cross = np.cross(c-a,b-a)
    normal = np.zeros_like(p)
    for i in range(3):
        np.add.at(normal,surface[:,i],normalized(cross))
    adjacent = sparse.csr_matrix((np.ones(surface.size),(surface.ravel(),np.roll(surface,1,axis=1).ravel())),
                                 shape=(len(p),len(p)))
    adjacent = adjacent.maximum(adjacent.T)
    adjacent.data[:]=1
    for _ in range(4):
        normal = .6*normalized(normal) + .4*normalized(adjacent @ normalized(normal))
    normal = normalized(normal)
    normal[:,1] *= -1
    edit = fade[inv]>0
    changed = ids[edit]
    ix = inv[edit]
    extra = len(p)-len(points)
    rep = np.r_[ids[first],np.arange(len(v),len(v)+extra)]
    row = np.zeros((extra,8),dtype='<f4')
    row[:,:3] = p[len(points):]
    row[:,3:5] = [.09,.202]
    row[:,5:] = normal[len(points):]
    changes = v[changed].copy()
    changes[:,:3] = p[ix]
    k = np.clip(fade[ix]*2.6,0,1)[:,None]
    changes[:,5:] = normalized(k*normal[ix]+(1-k)*changes[:,5:])
    assert head.max()<end
    return mobile[head], (changed, changes, row, rep[cap])


def output(dest):
    v,head,tris,end = head_scan()
    hair, (changed, changes, row, cap) = split(v,head,tris,end)
    def packed(array):
        return pack(array.tobytes(),[(array.nbytes,array.strides[0])])
    # Each area of the revealed scalp takes its soft contact shade
    # from a small neighbourhood of real hair. Save local references
    # only. These are lighting samples, never springs or constraints.
    from scipy.spatial import cKDTree
    skin = np.r_[head[~hair],len(v)+np.arange(len(row))]
    fibers = head[hair]
    points = np.vstack((v[:,:3],row[:,:3]))
    points[changed] = changes[:,:3]
    face = points[skin]
    xi,yi,zi = face.T
    eligible = np.flatnonzero((yi<98) & ((yi<65)|(zi<24)|(abs(xi) > 23)))
    # Sample in the circumferential and vertical directions to soften
    # fluctuations where a single lock slides past the temple.
    probe = face[eligible]
    x,_,z=probe.T
    tangent = normalized(np.c_[z-2.75,np.zeros(len(probe)),.46-x])
    q = np.stack([probe,probe+3.4*tangent+[0,2,0],probe-3.4*tangent+[0,-2,0]])
    distance,near = cKDTree(points[fibers]).query(q)
    ambient = np.ascontiguousarray(np.c_[eligible,near.T][distance[0]<22],dtype='<u2')
    # Keep the separation bit-exact at duplicated UV coordinates.
    fields = np.packbits(hair,bitorder='little')
    data = dict(end=end,count=len(head),base=len(v),shade=packed(ambient),
                field=base64.b64encode(fields.tobytes()).decode(),
                move=packed(changed.astype('<u4')),update=packed(np.ascontiguousarray(changes)),
                vertices=packed(row),faces=packed(np.ascontiguousarray(cap,dtype='<u4')))
    dest.write_text('// Generated by tools/locks.py. Hair ownership and contiguous scalp.\n'
                    'const hairSamples='+json.dumps(data,separators=(',',':'))+'\n')
    print(hair.sum(),'hair vertices;',len(cap),'new faces;',len(changed),'smoothed joins')


if __name__ == '__main__':
    import sys
    from pathlib import Path
    output(Path(sys.argv[1]) if len(sys.argv)>1 else root/'hair-map.js')
