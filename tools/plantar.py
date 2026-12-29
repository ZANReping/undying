"""Independent plantar loft for the game rig.

Replace both load-bearing surfaces with new triangle disks from a set of
last sections. Only the open edges are inputs to the stitch. There is no
height sampling from the removed triangles. Runs at asset build time.
"""
from collections import defaultdict
import json
from pathlib import Path
import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from mesh import arr, rid, n, F, root
from compact import pack, unpack

C = .46
D = np.sqrt(1-C*C)


def frame(rows, side):
    """U grows laterally. L follows the foot, T is height over a tilted last."""
    x, y, z = rows[:, :3].T.astype(float)
    u = (np.abs(x)-np.interp(y, [540, 570, 596], [14,14,15]))*.97
    v = (y-540)*59/57
    w = (z-np.interp(y, [540,558], [-4,-9]))*.94
    l = (v-43)*C+(w-19)*D+1.7438*(side-5)
    h = -(v-43)*D+(w-19)*C+1.33005*(side-5)
    u -= 1.07*(side-5)
    return np.stack((u, l, h+.215*l+10), axis=-1)


def bind(p, side):
    u, l, t = p.T
    h = t-.215*l-10-1.33005*(side-5)
    d = l-1.7438*(side-5)
    v = 43+C*d-D*h
    w = 19+D*d+C*h
    y = 540+v*57/59
    x = (u+1.07*(side-5))/.97+np.interp(y, [540,570,596], [14,14,15])
    z = w/.94+np.interp(y, [540,558], [-4,-9])
    return np.stack((x if side==6 else -x, y, z), axis=-1)


def smooth(a, b, x):
    v = np.clip((x-a)/(b-a), 0., 1.)
    return v*v*(3-2*v)


def last(side):
    # Longitudinal station, inner and outer extent of the load surface,
    # then heights at seven transverse landmarks from the medial rim to
    # the outside. The posterior cap has a broad pear-shaped cushion. The
    # high, recessed navicular side winds into the first metatarsal head.
    sections = np.array([
        [-38.08, -4.82,  1.88,  5.28,4.11,3.34,3.03,3.39,4.22,5.36],
        [-37.13, -6.14,  3.10,  5.00,3.20,2.29,1.90,2.20,3.27,5.08],
        [-35.74, -7.52,  4.35,  4.81,2.53,1.18, .76,1.16,2.44,4.78],
        [-33.80, -8.53,  5.28,  4.60,1.92, .34,-.14, .26,1.79,4.51],
        [-31.30, -9.04,  5.94,  4.60,1.62,-.04,-.54,-.09,1.42,4.36],
        [-28.10, -8.98,  6.45,  4.73,1.99, .18,-.35,-.04,1.18,4.19],
        [-25.30, -8.16,  6.87,  4.97,2.82,1.14, .30, .23,1.12,4.16],
        [-22.22, -6.85,  7.31,  5.26,4.21,2.68,1.37, .61,1.24,4.12],
        [-18.74, -5.59,  7.64,  5.69,5.26,4.26,2.68,1.26,1.37,4.11],
        [-15.56, -5.10,  7.84,  5.85,5.55,4.80,3.21,1.63,1.38,4.06],
        [-12.97, -5.68,  8.17,  5.70,5.18,4.43,3.02,1.53,1.24,3.95],
        [-10.31, -6.83,  8.62,  5.38,4.52,3.67,2.57,1.22, .94,3.94],
        [ -7.56, -8.46,  9.15,  4.93,3.48,2.82,2.04,1.05, .69,3.80],
        [ -5.38, -9.83,  9.72,  4.20,2.24,1.95,1.65, .93, .54,3.69],
        [ -3.55,-10.73, 10.21,  3.91,1.41,1.11,1.16, .77, .51,3.63],
        [ -1.52,-11.78, 10.77,  3.82, .95, .42, .62, .49, .42,3.48],
        [   .55,-12.45, 11.24,  3.83, .83, .26, .31, .24, .34,3.39],
        [  2.86,-12.87, 11.72,  4.24,1.34, .54, .32, .22, .41,3.28],
    ])
    # Sample the high-curvature heel and margins more closely.
    station = np.linspace(-38.08, 2.86, 62)
    lo, hi, *level = PchipInterpolator(sections[:,0], sections[:,1:])(station).T
    a = np.linspace(-1,1,33)
    f = np.sin(a*1.256)/np.sin(1.256)
    u = lo[:, None]+(hi-lo)[:, None]*(.5+.5*f)
    v = station[:, None]
    l = v-.34*u*smooth(-26.4, -3.6, v)
    # Curl the perimeter from the heel cushion into the calcaneus.
    l += (f*f*1.09-.16)*(1-smooth(-38.08,-33.25,v))
    t = CubicSpline([-1,-.824,-.492,0,.459,.819,1],level)(f).T
    def bump(x, y):
        return np.exp(-x*x-y*y)
    # Distinct load-bearing pads. The first head and the lateral border
    # carry more load, with a soft transverse hollow at the centre.
    t -= .93*bump((u+8.21)/3.41, (v-.84)/3.62)
    t -= .58*bump((u-8.06)/2.41, (v-1.39)/3.42)
    t -= .44*bump((u+3.05)/2.58, (v-1.59)/3.16)
    t -= .34*bump((u-1.59)/2.22, (v-1.26)/3.18)
    t += .31*bump((u+5.81)/1.26, (v+1.06)/3.42)
    t += .49*bump((u-.6)/4.78, (v+6.47)/3.51)
    t -= .31*bump((u-5.56+.13*(v+16))/2.33, (v+15.9)/5.18)
    t += .26*bump((u+2.2)/4.36, (v+23.52+.054*(u+1.71)**2)/1.12)
    t += .24*bump((u+4.43)/4.91, (v+4.68-.19*u-.024*u*u)/.73)
    # The ankles have different orientations in the bind pose. Switch
    # handedness here so that mirroring the skin does not mirror a twist.
    u += (side-5)*(.28-.24*smooth(-24,1,v))
    t += (side-5)*(.31+.39*smooth(-16,3,v))
    grid = np.arange(u.size).reshape(u.shape)
    x, y, z, w = [q.ravel() for q in
        (grid[:-1,:-1], grid[:-1,1:], grid[1:,1:], grid[1:,:-1])]
    points = np.stack([u,l,t],-1).reshape(-1,3)
    # Choose the shorter diagonal. Both triangles have a consistent
    # winding in material coordinates, before reflection to the left foot.
    inv = np.linalg.norm(points[x]-points[z],axis=1)>np.linalg.norm(points[y]-points[w],axis=1)
    quad = np.stack([x,y,z,w],-1)
    quad[inv] = np.roll(quad[inv], 1, axis=1)
    faces = quad[:,[[0,1,2],[0,2,3]]].reshape(-1,3)
    ring = np.r_[grid[0,:-1], grid[:-1,-1], grid[-1,:0:-1], grid[:0:-1,0]]
    return points, faces, ring, grid


def boundary(fs, points):
    # UV islands can supply two indices for a single point on the opening.
    vertices = np.unique(fs)
    _, inv = np.unique(points[vertices,:3], return_inverse=True, axis=0)
    j = np.zeros(len(points), int)
    j[vertices] = inv.ravel()
    a = j[fs]
    graph = defaultdict(set)
    back = dict(zip(a.ravel(),fs.ravel()))
    for i,k in zip(a.ravel(),np.roll(a,-1,axis=1).ravel()):
        if k in graph[i]:
            graph[i].remove(k)
            graph[k].remove(i)
        else:
            graph[i].add(k)
            graph[k].add(i)
    left = {u for u, edge in graph.items() if edge}
    loop = [min(left)]
    while len(loop)<len(left):
        options = graph[loop[-1]]-set(loop)
        assert options, 'Expected a single plantar opening'
        loop.append(min(options))
    assert loop[0] in graph[loop[-1]]
    return np.array([back[v] for v in loop])


def strip(p, outer, inner):
    """Join two nonuniform cyclic boundaries by a minimum-energy bridge."""
    r = p[outer]
    if np.cross(r, np.roll(r,-1,axis=0))[:,2].sum()<0:
        outer = outer[::-1]
    outer = np.roll(outer, -np.argmin(np.linalg.norm(p[outer]-p[inner[0]],axis=1)))
    m,n = len(outer),len(inner)
    a = np.r_[outer,outer[0]]
    b = np.r_[inner,inner[0]]
    A = p[a][:,None]
    B = p[b][None,:]
    # Desired outward direction turns from the sole into the foot wall.
    def cost(x,y,z):
        v,w = y-x,z-x
        normal = np.cross(v,w)
        area = np.linalg.norm(normal,axis=2)+1e-10
        length = ((v*v+w*w+(v-w)**2).sum(2))
        center = (x+y+z)/3
        u,l,t = center.transpose(2,0,1)
        rear = smooth(-31,-38,l)
        side = smooth(1,5.4,t)
        direction = np.stack([-(u+1)*.14*side, rear*1.25, 1-.58*side],axis=2)
        score = (normal*direction).sum(2)/np.linalg.norm(direction,axis=2)/area
        return length+1.7*length/area+4800*np.minimum(0,score-.05)**2
    ac = cost(A[:-1], A[1:], B)
    bc = cost(B[:,1:], B[:,:-1], A)
    score = np.zeros((m+1,n+1))
    route = np.zeros((m+1,n+1),bool)
    for i in range(m+1):
        for k in range(n+1):
            if i+k==0: continue
            x = score[i-1,k]+ac[i-1,k] if i else np.inf
            y = score[i,k-1]+bc[i,k-1] if k else np.inf
            route[i,k] = x<y
            score[i,k] = min(x,y)
    i,k = m,n
    result = []
    while i+k:
        if route[i,k]:
            result.append([a[i-1],a[i],b[k]])
            i -= 1
        else:
            result.append([b[k],b[k-1],a[i]])
            k -= 1
    return np.array(result)



def pulp(p, meta, side):
    """Set each digital pad from its own profile in joint space."""
    u,l,t = p.T
    s = l+.34*u
    j = np.clip(np.rint(meta[:,0]),0,4).astype(int)
    toe = meta[:,1]
    # Profile in the oblique metatarsal frame. Plantar rolls are broad
    # near the head, narrow under each hinge and round off at the tip.
    f = np.array([3.8,5.8,7.6,9.6,11.4,13.1,14.8,16.9,18.25,19.5,21.1])
    curves = np.array([
        [-11.82,-11.57,-10.54,-9.63,-9.06,-9.47,-9.33,-9.95,-10.02,-9.47,-7.46],
        [-11.35,-11.16,-10.64,-9.46,-8.33,-8.51,-8.07,-8.96,-9.33,-9.29,-8.43],
        [-10.69,-10.21, -9.61,-9.16,-8.24,-8.41,-8.04,-9.14,-9.54,-9.39,-7.32],
        [-10.18, -9.58, -9.26,-8.78,-8.42,-8.47,-8.36,-9.36,-9.63,-8.94,-6.85],
        [ -9.35, -9.08, -8.67,-8.33,-8.06,-8.22,-8.81,-9.48,-7.75,-7.50,-7.35]
    ])
    center = np.array([-9.65,-3.48,1.18,5.52,10.04])[j]
    center += np.array([.41,.33,.19,.08,-.32])[j]*smooth(7,17,s)
    width = np.array([3.71,2.19,2.04,1.89,1.94])[j]
    dx = (u-center)/width
    depth = PchipInterpolator(f,curves.T)(np.clip(s-.29*dx*width,f[0],f[-1]))[np.arange(len(s)),j]
    # A gently flattened centre and steeper radius where the pulp
    # turns around each side. Only the ventral half is retopologised.
    t0 = depth + np.array([.50,.57,.69,.84,1.0])[j]*(side-5)-.215*u+.215*l+10
    t0 += (1-np.sqrt(1-np.minimum(.995,dx**2)))*np.array([3.88,2.93,2.84,2.69,2.37])[j]
    t0 += .14*dx*width
    ref = np.array([-9.26,-8.72,-8.82,-8.97,-8.76])[j]-.215*u+.215*l+10
    ref += np.array([.50,.57,.69,.84,1.0])[j]*(side-5)
    pad = smooth(.84,0,(t-ref)/width)*smooth(1.05,.48,abs(dx))*smooth(9.2,12.4,s)
    pad *= smooth(np.array([21.06,21.45,20.99,20.11,17.96])[j],
                  np.array([18.52,19.15,18.74,17.85,15.84])[j],s)*toe
    t += pad*(t0-t)
    # Common transverse sulcus behind the individually curved pads.
    edge = s-7.91-.079*u-.47*np.sin(.51*u)
    load = smooth(5.42,1.54,t-.215*l-.215*u)
    t += (.39*np.exp(-(edge/.98)**2)-.26*np.exp(-((edge+2.6)/1.66)**2))*load
    # The transfer to the toe springs takes place at the first ring.
    target = .22+.52*(side-5)+.39*np.exp(-((u+5.84)/1.95)**2)
    target -= .36*np.exp(-((u+8.44)/2.87)**2)
    target += 4.0*smooth(8.83,13.76,-u)+3.4*smooth(9.08,12.89,u)
    m = smooth(7.55,3.91,s)*smooth(5.48,1.26,t)
    t += m*(target-t)*.86


def fair(p, faces, ring, grid, edge):
    # Dampen irregular spacing just at the stitch. The edge supplied
    # by the instep and toes, and all interior landmarks, remain fixed.
    old = p.copy()
    selected = np.zeros(len(p))
    selected[grid] = .06
    selected[grid[:,1]] = .31
    selected[grid[:,-2]] = .31
    selected[grid[1]] = .27
    selected[grid[-2]] = .19
    selected[ring] = .56
    selected[edge] = 0
    which = np.flatnonzero(selected)
    a,b = faces.ravel(),np.roll(faces,-1,axis=1).ravel()
    a,b = np.r_[a,b],np.r_[b,a]
    for i in range(7):
        q = np.zeros_like(p)
        weights = 1/np.maximum(.42,np.linalg.norm(p[b]-p[a],axis=1))
        np.add.at(q,a,p[b]*weights[:,None])
        div = np.bincount(a,weights,minlength=len(p))
        target = q[which]/div[which,None]
        p[which] += selected[which,None]*(target-p[which])+.086*(old[which]-p[which])



def medial_profile(p, side):
    """Rebalance the longitudinal vault and the two hallux phalanges.

    T is measured above the heel-to-ball tangent. Apply one continuous
    mapping to the welded surface on both sides of each boundary. The
    great toe's transverse width, nail chart and forward reach are fixed.
    """
    u,l,t = p.T
    dome = np.exp(-((l+15.83)/9.18)**2)
    floor = smooth(15.,5.3,t)*smooth(-35.,-26.,l)*smooth(3.,-5.,l)
    inside = smooth(5.8,-3.8,u)
    rise = dome*floor*(.75+.74*inside)
    # The plantar fascia has a long, shallow lateral curve and a higher
    # medial vault. The heel pad and metatarsal heads remain loaded.
    t += rise
    inset = smooth(-1.2,-6.18,u)*dome*smooth(2.45,6.24,t)*smooth(17.,10.13,t)
    u += .46*inset
    # Work along the oblique first ray. Flexion and the nail plate are
    # evaluated later on this same surface. Keep the first joint full,
    # taper the shaft and round off the end of the pad under the nail.
    ray = l+.034*u-2.935
    amount = smooth(3.83,10.23,ray)*smooth(-4.72,-6.52,u)
    bulb = smooth(12.83,17.93,ray)
    scale = amount*(.196+.134*bulb)
    center = 9.25+.24*(ray-10)+.46*(side-5)
    t -= scale*(t-center)+amount*(.29+.51*bulb)
    return np.maximum.reduce([amount,rise,inset])


def contours(p, side):
    """Seat the heel and metatarsals on one tilted plane.

    U, L and T are signed distances in the last, not texture coordinates.
    Work in this frame for both the welded skin and the articulated pivots.
    The mask below the instep ends short of the original scan boundary.
    """
    u,l,t = p.T
    v = l+.34*u
    lr = side-5.5
    inside = smooth(5.25,-4.5,u)
    sole = smooth(11.36+5.*smooth(-1,-5,u),7.62,t)
    def g(x,width):
        return np.exp(-(x/width)**2)
    # Tuck up the navicular side. The outside of the foot still bears
    # load between the heel and little toe, with a much lower vault.
    span = g(l+15.4+.13*u,9.12)*smooth(-32,-22,l)*smooth(2,-7,l)
    instep = g(l+15.6,10.1)*smooth(-2.8,-8.6,u)*smooth(4.6,9.51,t)
    dt = (1.28+.19*lr)*span*inside-.53*g(l+15.,8.95)*g(u-6,3.6)
    du = (.92+.14*lr)*instep + .19*span*inside
    # A broad off-axis calcaneal cushion, rounded under the heel with
    # the lower edge blending forward into the load-bearing lateral band.
    heel = g(l+30.72,6.1)*g(u+2.15,5.62)
    dt -= .46*heel
    du -= .41*heel
    # Each metatarsal head has a different width and station on a
    # transverse arc. The undersurface lifts just behind the toe webs.
    pads = ((-8.59,.43,3.35,.46),(-3.14,1.48,2.35,.53),
            (1.4,1.66,2.24,.44),(5.2,1.41,1.97,.31),(8.74,.97,2.22,.26))
    for x,y,w,h in pads:
        dt -= h*g(u-x,w)*g(v-y-.075*(u-x),3.2)
    dt += .41*g(v-5.67-.09*u,1.69)*g(u,10.9)
    du += .14*g(u-11.68,2.2)*g(v-1.3,3.2)
    du *= sole
    dt *= sole
    # Splay at the bases gives way to adduction towards the outer tip.
    # Keep displacement continuous across the webs and rigid at the nail.
    tips = smooth(6.8,20.,v)
    axes = [-9.23,-3.15,1.39,5.6,9.76]
    def field(values):
        return PchipInterpolator(axes,values)(np.clip(u,axes[0],axes[-1]))
    du += tips*field([.29+.07*lr,.11,.023,-.21,-.53-.07*lr])
    dl = tips*field([.29-.1*lr,.14+.055*lr,-.035,-.25,-.31])
    dt += .215*dl + tips*field([-.26,-.23,.01,.12,.20])
    # Fuller distal plantar pads, with a shallow flexion hollow at
    # the proximal edge of each. Protect the dorsal plate and its UVs.
    height = field([11.2,9.56,7.91,6.21,4.65])+.135*(v-17.)
    low = smooth(.05,-1.9,t-height)
    tip = field([17.76,18.31,17.82,17.04,14.95])
    dt += low*smooth(9.,13.,v)*(.28*g(v-tip+4.03,1.42)
          -field([.46,.58,.54,.48,.37])*g(v-tip,2.51))
    u += du
    l += dl
    t += dt


def shape_feet(add, ids, feet):
    for side in (5,6):
        select = np.flatnonzero((ids==side)&(add[:,1]>541))
        p = frame(add[select],side)
        contours(p,side)
        add[select,:3] = bind(p,side)
        rays = feet.get(str(side)) or feet[side]
        joints = [joint for ray in rays for joint in ray]
        x,y,z,r = np.array(joints).T
        u = x-1.07*(side-5)
        l = (y-43)*C+(z-19)*D+1.7438*(side-5)
        t = -(y-43)*D+(z-19)*C+1.33005*(side-5)+.215*l+10
        rest = np.stack((u,l,t), axis=-1)
        p = rest.copy()
        # Carry the hallux shaft and all five hinge chains through the
        # same mapping as the vertices. Radius is in the orthogonal frame.
        medial_profile(p[:len(rays[0])],side)
        contours(p,side)
        du,dl,dt = (p-rest).T
        dh = dt-.215*dl
        r[:3] = [3.61,3.07,2.92]
        rig = np.stack((x+du,y+C*dl-D*dh,z+D*dl+C*dh,r), axis=-1)
        for joint,coords in zip(joints,rig.round(5).tolist()):
            joint[:] = coords


def blend_flanks(rows, kinds, base, extra, omitted, spec):
    """Blend the end of the new patch into the ankle and dorsal foot.

    Weld UV islands for curvature only, preserving their chart boundaries.
    Position changes to original edge points are represented by indexed
    replacement vertices in the refinement, never edits to the source GLB.
    """
    bank = np.r_[base,extra]
    updated = np.zeros(len(rows),bool)
    for side in [5,6]:
        select = (kinds==side)&(rows[:,1]>541)
        cut = bank[select[bank].all(1)]
        vertices = np.unique(cut)
        unique,inv = np.unique(rows[vertices,:3],return_inverse=True,axis=0)
        key = np.full(len(rows),-1,int)
        key[vertices] = inv.ravel()
        tri = key[cut]
        p = frame(unique,side)
        u,l,t = p.T
        v = l+.34*u
        # Roll the rounded lateral border up into the dorsum. Recess
        # the medial outline towards the navicular. Falloff in height
        # leaves both the plantar vault and the extensor tendons free.
        outer = smooth(3.15,6.01,t)*smooth(11.66,8.23,t)
        band = outer*smooth(-42.4,-38.4,l)*smooth(7.68,3.68,v)
        width = .51*np.exp(-((l+16.42)/7.54)**2)
        waist = 1.23*np.exp(-((l+15.5)/7.26)**2)
        u += (waist*smooth(-1,-5,u)-width*smooth(4,8,u))*band
        # Weight the stitch more heavily than neighbouring rings. At
        # the toe roots ease in along the ray to avoid pinching a wide
        # metatarsal onto one of the narrow, denser hinge rings.
        front = smooth(1.28,3.49,v)*smooth(7.22,4.43,v)*smooth(9.78,6.39,t)
        w = np.maximum(band,front*.89)
        w *= smooth(550.6,557.5,unique[:,1])
        idx = np.flatnonzero(w>1e-5)
        a,b = tri.ravel(),np.roll(tri,-1,axis=1).ravel()
        a,b = np.r_[a,b],np.r_[b,a]
        old = p.copy()
        for k in range(14):
            # Normal flow removes angular steps without pulling the
            # irregular interface into the denser half of the mesh.
            nrm = np.zeros_like(p)
            A,B,C = p[tri].transpose(1,0,2)
            vec = np.cross(B-A,C-A)
            for i in range(3):
                np.add.at(nrm,tri[:,i],vec)
            nrm /= np.maximum(1.e-9,np.linalg.norm(nrm,axis=1))[:,None]
            d = p[b]-p[a]
            strength = 1/np.maximum(np.linalg.norm(d,axis=1),.18)
            q = np.zeros_like(p)
            np.add.at(q,a,d*strength[:,None])
            q /= np.bincount(a,strength,minlength=len(p))[:,None]
            proj = np.einsum('ij,ij->i',q,nrm)[:,None]*nrm
            correction = .54*proj+.124*(q-proj)+.034*(old-p)
            p[idx] += w[idx,None]*correction[idx]
        # Give the first and fifth rays a rounded flank, without
        # broadening their interphalangeal joints or the toes.
        outer = smooth(8.2,12.46,abs(u))*np.exp(-((v-3.16)/4.39)**2)
        u += np.sign(u)*.379*outer*smooth(0,.58,w)
        new = medial_profile(p,side)
        w = np.maximum(w,new)
        move = vertices[w[inv.ravel()]>1e-5]
        updated[move] = True
        rows[move,:3] = bind(p[key[move]],side)
        print('Fairing',side,len(move),'points')

    take = updated[base].any(1)
    index = np.delete(np.arange(len(F)),omitted)
    omitted = np.r_[omitted,index[take]]
    ids = np.flatnonzero(updated[:n])
    j = spec['soleStart']
    spec['soleStart'] += len(ids)
    spec['footStart'] += len(ids)
    spec['handStart'] += len(ids)
    spec['flankStart'],spec['flankCount'] = j,len(ids)
    index = np.arange(len(rows))
    index[j:] += len(ids)
    index[ids] = j+np.arange(len(ids))
    rows = np.r_[rows[:j],rows[ids],rows[j:]]
    kinds = np.r_[kinds[:j],kinds[ids],kinds[j:]]
    return rows[n:],kinds[n:],index[np.r_[base[take],extra]],omitted



def remodel(spec):
    if spec.get('soleCount'):
        raise ValueError('Input already contains a last')
    def decoded(name,dtype):
        return np.frombuffer(unpack(spec[name]),dtype)
    rows = np.r_[arr,decoded('add','<f4').reshape(-1,8)]
    kinds = np.r_[rid,decoded('regions','u1')]
    omit = decoded('omit','<u4')
    ind = np.delete(np.arange(len(F)),omit)
    tri = np.r_[F[ind],decoded('tri','<u4').reshape(-1,3)].astype(int)
    start,end = spec['footStart'],spec['handStart']
    meta = decoded('footData','<f4').reshape(-1,6)
    remove = np.zeros(len(tri),bool)
    blocks,links,regions = [],[],[]
    for side in [5,6]:
        q = frame(rows,side)
        u,l,t = q.T
        inside = (kinds==side)&(rows[:,1]>548)&(l+.34*u<4.31)&(t<7.35)
        rm = inside[tri].all(1)
        edge = boundary(tri[rm],rows)
        remove |= rm
        sels = np.flatnonzero(kinds[start:end]==side)
        data = q[sels+start]
        pulp(data,meta[sels],side)
        rows[sels+start,:3] = bind(data,side)
        q[sels+start] = data
        points,faces,ring,grid = last(side)
        off = len(q)
        grid += off
        ring += off
        faces += off
        p = np.r_[q,points]
        bridge = strip(p,edge,ring)
        new = np.r_[faces,bridge]
        fair(p,new,ring,grid,edge)
        # Match the signed winding of the mesh at the interface.
        native = q[tri[rm]]
        direction = np.cross(native[:,1]-native[:,0],native[:,2]-native[:,0])[:,2].sum()
        if direction<0:
            new = new[:,::-1]
        # A small parametric chart for the added vertices. The shader
        # evaluates their skin and grooves in material space.
        row = np.zeros((len(points),8),dtype='<f4')
        row[:,:3] = bind(p[off:],side)
        row[:,3] = .5+.001*p[off:,0]
        row[:,4] = .07+.001*p[off:,1]
        a,b,c = bind(p,side)[new].transpose(1,0,2)
        norms = np.cross(b-a,c-a)
        mag = np.linalg.norm(norms,axis=1)
        normals = np.zeros_like(p)
        for k in range(3):
            np.add.at(normals,new[:,k],norms)
        normals /= np.maximum(np.linalg.norm(normals,axis=1)[:,None],1e-10)
        row[:,5:] = normals[off:]*[1,-1,1]
        facing = np.einsum('ij,ij->i',norms,normals[new].mean(1))/mag
        print('Plantar',side,rm.sum(),'removed,',len(new),'new faces,',len(edge),
              'edge vertices, smallest area',round(mag.min(),4),'min facing',round(facing.min(),4))
        if (facing<.03).any():
            bad = np.where(facing<.03)[0]
            print('Facing',len(bad),new[bad[:3]], np.round(p[new[bad[:3]]],2))
        new[new>=off] += sum(map(len,blocks))
        blocks.append(row)
        links.append(new)
        regions.extend([side]*len(row))
    extra = np.concatenate(blocks)
    # Retire any orphaned subdivision vertices. Existing source UV
    # copies stay indexed for regenerating the other garments.
    omitted = np.r_[omit,ind[remove[:len(ind)]]]
    faces = np.concatenate([tri[len(ind):][~remove[len(ind):]]]+links)
    active = np.ones(len(rows),bool)
    active[spec['archStart']:start] = False
    active[np.unique(faces[faces<len(rows)])] = True
    order = np.r_[np.flatnonzero(active[:start]),np.arange(len(rows),len(rows)+len(extra)),np.arange(start,len(rows))]
    remap = np.zeros(len(rows)+len(extra),int)
    remap[order] = np.arange(len(order))
    add = np.r_[rows,extra][order][n:]
    ids = np.r_[kinds,np.array(regions,'u1')][order][n:]
    spec.update(soleStart=int(remap[len(rows)]),soleCount=len(extra),
                archCount=int(remap[len(rows)])-spec['archStart'],
                footStart=int(remap[start]),handStart=int(remap[end]))
    add,ids,final,omitted = blend_flanks(np.r_[arr,add],np.r_[rid,ids],
        np.delete(F,omitted,axis=0),remap[faces],omitted,spec)
    shape_feet(add,ids,spec['feet'])
    for key,a,dt,size in [('add',add,'<f4',32),('regions',ids,'u1',1),
                          ('tri',final,'<u4',4),('omit',omitted,'<u4',4)]:
        raw = np.asarray(a,dtype=dt).tobytes()
        spec[key] = pack(raw,[(len(raw),size)])
    return spec


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base',type=Path,help='Rig refinements before inserting the plantar loft')
    parser.add_argument('--out',type=Path,default=root/'refinements.js')
    args = parser.parse_args()
    source = json.loads(args.base.read_text().split('const scanRefinement=')[-1].rstrip(' ;\n'))
    result = remodel(source)
    args.out.write_text('// Generated by tools/refine.py and tools/plantar.py.\nconst scanRefinement='+
                        json.dumps(result,separators=(',',':'))+';\n')
