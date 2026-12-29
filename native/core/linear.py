"""Hoist bounds checks out of simple affine loops in the source kernels."""
import re


def hoist(source, name, guard, lengths, replacements=()):
    """Substitute verified contiguous spans. Indirect accesses remain Views."""
    begin = source.index(' ' + name + '(')
    body = source.index('{', begin)
    end = source.index('\n}', body)
    sig = source[begin:body]
    loop = source[body+1:end]
    checks = [' if(' + guard + ')throw Bounds{};'] if guard else []
    for key, count in lengths.items():
        sig, matches = re.subn(r'(View<\w+> )' + key + r'\b', r'\1' + key + 'View', sig)
        if matches != 1:
            raise ValueError((name, key, matches))
        optional = count.startswith('?')
        length = count.lstrip('?')
        expr = f'{key}View.range({length})'
        if optional:
            expr = f'{key}View ? {expr} : nullptr'
        checks.append(f' auto *{key}={expr};')
    for before, after in replacements:
        if loop.count(before) != 1:
            raise ValueError((name, before))
        loop = loop.replace(before, after)
    return source[:begin] + sig + '{\n' + '\n'.join(checks) + loop + source[end:]


def optimize(source):
    # All three planes and every relaxation sweep use the same row counts.
    # Guard the first accessed row because planes[8*(k/3)+4*(i-1)] may
    # refer to the second half of the previous row.
    source = hoist(source, 'clothContact',
                   'stride<3||stride%3||stride>n||n%3',
                   dict(p='n', seed='n', inv='n/3', settle='n/3', neutral='n',
                        planes='8*(n/3)', active='3', solid='3'),
                   [('View<Capsule> s=solid+i;', 'const auto *s=solid+i;'),
                    ('View<float> q=planes+', 'const auto *q=planes+')])
    source = hoist(source, 'lining', 'length<0||length%5||passes<0||passes>1024',
                   dict(edges='length'),
                   [('double x=(double)p[b]-p[a],y=(double)p[b+1]-p[a+1],z=(double)p[b+2]-p[a+2];',
                     '''auto *pa=p.checked(a,12),*pb=p.checked(b,12);
   double x=(double)pb[0]-pa[0],y=(double)pb[1]-pa[1],z=(double)pb[2]-pa[2];'''),
                    ('p[a]+=x*u;p[a+1]+=y*u;p[a+2]+=z*u;', 'pa[0]+=x*u;pa[1]+=y*u;pa[2]+=z*u;'),
                    ('p[b]-=x*v;p[b+1]-=y*v;p[b+2]-=z*v;', 'pb[0]-=x*v;pb[1]-=y*v;pb[2]-=z*v;')])
    # For the grid, fillMap clips both scanline endpoints inside [0,w-1]
    # and [min_y,h-1]. Keep per-index checks for all sparse triangle data.
    source = hoist(source, 'fillMap', 'width<=0||height<=0||min_y<0||length<3',
                   dict(tri='count', p='length', depth='int64_t(width)*height',
                        bottom='?int64_t(width)*height', clip='?4'))
    source = hoist(source, 'relaxCloth', None,
                   dict(p='3ull*count', reference='3ull*count', weights='count',
                        rows='count', start='count+1ull', rate='count', solid='3',
                        correction='3ull*count', tmp='3ull*count'),
                   [('View<Capsule> s=solid+q;', 'const auto *s=solid+q;'),
                    ('u32 k=neighbors[a];', 'u32 k=neighbors[a];if(k>=3*count-2)throw Bounds{};'),
                    ('View<float> old=correction;', 'auto *old=correction;')])
    # Fixed-fit panels store a vector per node and five scalars per edge.
    # Both passes through the binding map use indirect XYZ offsets. Check
    # each against the node lattice before operating on the full triple.
    lattice = {'from': 'count', 'offset': 'count+1ull', 'power': 'count',
               'inv': 'nodes', 'a': '3ull*nodes', 'q': '3ull*nodes', 'edge': 'length'}
    binding = 'u32 u=map[j];'
    edge = 'int i=checkedIndex(edge[k]),j=checkedIndex(edge[k+1]);'
    changes = [
        (edge, edge + '\n   if(u32(i)>u32(3*nodes-3)||u32(j)>u32(3*nodes-3))throw Bounds{};'),
        ('double x=p[k]-314.,y=p[k+1]-207.,z=p[k+2];',
         '''const auto *input=p.checked(k,3*sizeof(float));
  double x=input[0]-314.,y=input[1]-207.,z=input[2];'''),
        ('p[k]+=x*v;p[k+1]+=y*v;p[k+2]+=z*v;',
         '''auto *output=p.checked(k,3*sizeof(float));
  output[0]+=x*v;output[1]+=y*v;output[2]+=z*v;'''),
    ]
    for target in ('a[u]+=', 'x+=q[u]'):
        tail = '\n   double f=weight[j];\n   ' + target
        changes.append((binding + tail, binding + 'if(u>u32(3*nodes-3))throw Bounds{};' + tail))
    source = hoist(source, 'panelFit', 'count<0||nodes<1||length<0||length%5', lattice, changes)
    source = hoist(source, 'normalizePanels', 'start>end||(end-start)%3', dict(n='end'))
    return source
