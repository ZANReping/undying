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
    return vectors(source)


def vectors(source):
    """Check a packed vector at its base, before loading any component."""
    xyz = '3*sizeof(float)'
    def once(text, old, new):
        if text.count(old) != 1:
            raise ValueError(old)
        return text.replace(old,new)

    # A vertex can border several hundred faces. Check each sparse index,
    # but keep the coordinates together in the register file.
    face = [
        ('''double ax=p[a],ay=p[a+1],az=p[a+2];
  double x=p[b]-ax,y=p[b+1]-ay,z=p[b+2]-az;
  double u=p[c]-ax,v=p[c+1]-ay,w=p[c+2]-az;''',
         f'''const float *pa=p.checked(a,{xyz}),*pb=p.checked(b,{xyz}),*pc=p.checked(c,{xyz});
  double ax=pa[0],ay=pa[1],az=pa[2];
  double x=pb[0]-ax,y=pb[1]-ay,z=pb[2]-az;
  double u=pc[0]-ax,v=pc[1]-ay,w=pc[2]-az;''')]
    source = hoist(source, 'accumulateFaces', 'length<0||length%3',
                   dict(faces='length', open='?length/3', write='?length'),face)
    source = hoist(source, 'panelNormals', 'length<0||length%3', dict(faces='length'),
                   face + [('u32 a=3*faces[j]', '''if((faces[j]|faces[j+1]|faces[j+2])>0x3fffffffu)throw Bounds{};
  u32 a=3*faces[j]''')])
    source = once(source,'void addNormal(View<float> n,double x,double y,double z){',
                  f'''void addNormal(View<float> dst,double x,double y,double z){{
 auto *n=dst.checked(0,{xyz});''')
    source = hoist(source, 'shadowAt', 'size<0||size%9',
                   dict(p='3', n='3', row='size'),
                   [('View<double> a=row+k;', 'const double *a=row+k;')])
    source = hoist(source, 'footShade','count<0',dict(vertices='count'),[
        ('View<float> v=field+6*(index-start);', '''int64_t base=6ll*(int64_t(index)-start);
  if(base<0||base>0xffffffffll)throw Bounds{};
  const auto *v=field.checked(u32(base),5*sizeof(float));''')])
    source = hoist(source,'palmNormals','count<0||end<start||start<0',
                   dict(at='count', ends='count+1ull', kernel='2ull*count',
                        scratch='3ull*count', skip='count'),[
        ('int q=neighbors[r];\n    x+=p[q];y+=p[q+1];z+=p[q+2];',
         f'const auto *q=p.checked(neighbors[r],{xyz});\n    x+=q[0];y+=q[1];z+=q[2];')])
    source = hoist(source,'average','end<start',dict(nb='end'),[
        ('u32 h=nb[i];\n  x+=src[h];y+=src[h+1];z+=src[h+2];',
         f'const auto *h=src.checked(nb[i],{xyz});\n  x+=h[0];y+=h[1];z+=h[2];')])
    source = hoist(source,'fairSkin','first<0||limit<first',
                   dict(offset='limit+1ull',end='limit+1ull',active='limit',weight='limit'),[
        ('''x+=p[h];y+=p[h+1];z+=p[h+2];
   nx+=n[h];ny+=n[h+1];nz+=n[h+2];''',
         f'''const float *pt=p.checked(h,{xyz}),*normal=n.checked(h,{xyz});
   x+=pt[0];y+=pt[1];z+=pt[2];
   nx+=normal[0];ny+=normal[1];nz+=normal[2];''')])
    source = hoist(source,'fairSeams','count<0||limit<0||limit>count||(jump>=0&&jump<limit&&original<jump)',
                   dict(enabled='count',offset='count+1ull',end='limit+1ull'))
    source = hoist(source,'poseShaft','count<0',dict(v='count'))
    source = hoist(source,'dress','count<0',
                   dict(out='3ull*count',course='count',fit='count',shape='3ull*count',
                        part='count',driver='count',relief='3ull*count'))
    # Runs are sparse, but each run maps a contiguous head and hair block.
    # Verify both ends in 64-bit arithmetic before converting to int.
    source = hoist(source,'poseHead','count<0||count%3||flowCount<0||flowCount%3',
                   dict(m='15',runs='count'),[
        (' for(int r=0,j=0;r<count;r+=3){', ' int j=0;\n for(int r=0;r<count;r+=3){'),
        ('  int end=3*runs[r+2];', """  uint64_t first=runs[r+1],last=runs[r+2];
  if(first>last)throw Bounds{};
  const float *b=base.range(j+9*(last-first));
  float *p=points.range(3*last),*n=normals.range(3*last);
  const float *flow=flowCount?shifts.range(flowCount):nullptr;
  int end=3*last;""")])
    return once(source, 'poseHead(View<float> p,View<float> n,View<float> b,View<float> flow,',
                'poseHead(View<float> points,View<float> normals,View<float> base,View<float> shifts,')
