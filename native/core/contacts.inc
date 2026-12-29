// Finite capsule pairs, in insertion order. A change of winner must update
// every field together so equal-depth contacts keep the first span.
namespace contacts {
enum Flags { Layer=1, Hips=2, Shoulder=4, Expose=8, SkipTie=16 };
struct Span {
    double radius, x, y, z, dx, dy, dz, length2, start, end;
    double x0, x1, y0, y1, z0, z1, kind;
};
constexpr size_t stride = 17;
static_assert(sizeof(Span) == stride*sizeof(double));
struct Hit {
    double depth, x, y, z, k, h, basis, first, second;
};

template<class T>
T *array(Local<Value> value, size_t &count) {
    if (!value->IsFloat64Array()) throw Bounds{};
    auto view=value.As<Float64Array>();
    size_t bytes=view->ByteLength();
    if (!bytes || bytes%sizeof(T)) throw Bounds{};
    auto buffer=view->Buffer();
    if (buffer->WasDetached() || buffer->IsSharedArrayBuffer()) throw Bounds{};
    count=bytes/sizeof(T);
    return reinterpret_cast<T*>(static_cast<uint8_t*>(buffer->Data())+view->ByteOffset());
}
inline double unit(double t) { return std::min(1., std::max(0.,t)); }
inline double square(double x) { return x*x; }
inline double lerp(double a,double b,double t) { return a+(b-a)*t; }
inline double hipWeight(double t) {
    double u=unit((t-.56)/(.08-.56));
    return u*u*(3-2*u);
}

bool layer(const Span &a,const Span &b,int flags,Hit &hit) {
    if (a.z0>b.z1) return false;
    double inset=flags&Hips ? 5.8*(hipWeight(a.start)+hipWeight(b.start)) : 0;
    double r=a.radius+b.radius-inset, l=b.dx*b.dx+b.dy*b.dy;
    double samples=std::ceil(std::sqrt(a.length2)/3.5);
    if (!(samples>=0 && samples<=65536)) throw Bounds{};
    int n=samples ? static_cast<int>(samples) : 1;
    bool changed=false;
    for (int i=0;i<=n;i++) {
        double k=double(i)/n;
        double x=a.x+k*a.dx-b.x, y=a.y+k*a.dy-b.y;
        double u=double(b.dz>0);
        if (l>.0001) {
            u=(x*b.dx+y*b.dy)/l;
            double q=std::max(0.,r*r-square(x-b.dx*u)-square(y-b.dy*u));
            u+=b.dz*std::sqrt(q/(l*b.length2));
        }
        u=unit(u);
        double z2=r*r-square(x-b.dx*u)-square(y-b.dy*u);
        if (z2<=0) continue;
        double gap=b.z+b.dz*u+std::sqrt(z2)-(a.z+a.dz*k);
        if (gap<=hit.depth) continue;
        hit.depth=gap;
        hit.k=lerp(a.start,a.end,k);
        hit.h=lerp(b.start,b.end,u);
        changed=true;
    }
    return changed;
}

bool closest(const Span &A,const Span &B,int flags,double side,Hit &hit) {
    if (A.z0>B.z1 || A.z1<B.z0 || ((flags&SkipTie) && B.kind==1)) return false;
    double x=A.x-B.x,y=A.y-B.y,z=A.z-B.z;
    double r=A.radius+B.radius;
    if (r<=hit.depth) return false;
    double a=A.length2,b=A.dx*B.dx+A.dy*B.dy+A.dz*B.dz,c=B.length2;
    double d=A.dx*x+A.dy*y+A.dz*z,f=B.dx*x+B.dy*y+B.dz*z;
    double det=a*c-b*b;
    double u=det>.000001 ? unit((b*f-c*d)/det) : 0;
    double v=c>.000001 ? (b*u+f)/c : 0;
    if (v<=0 || v>=1 || c<=.000001) {
        v=unit(v);
        u=a>.000001 ? unit((b*v-d)/a) : 0;
    }
    if ((flags&Expose) && A.start<.5 && A.end>.5) {
        double lower=(.5-A.start)/(A.end-A.start);
        if (u<lower) {
            u=lower;
            v=c>.000001 ? unit((b*u+f)/c) : 0;
        }
    }
    double dx=x+A.dx*u-B.dx*v,dy=y+A.dy*u-B.dy*v,dz=z+A.dz*u-B.dz*v;
    double dd=dx*dx+dy*dy+dz*dz;
    if (dd>=square(r-hit.depth)) return false;
    double k=lerp(A.start,A.end,u),distance=std::sqrt(dd);
    double depth=r-distance;
    if (flags&Shoulder) {
        depth=std::min(depth,(k-(B.kind==2 ? .39 : .4))*32.5);
        if (depth<=hit.depth) return false;
    }
    hit.depth=depth;
    hit.k=k;
    hit.h=lerp(B.start,B.end,v);
    hit.basis=v;
    hit.x=distance>.0001 ? dx/distance : side;
    hit.y=distance>.0001 ? dy/distance : 0;
    hit.z=distance>.0001 ? dz/distance : 0;
    return true;
}

// All three typed arrays remain live as arguments and the reduction has no
// callbacks. Copy the result at the end to tolerate overlapping views.
void solve(const Args &args) {
    try {
        size_t na, nb, capacity;
        auto a=array<Span>(args[0],na), b=array<Span>(args[1],nb);
        auto output=array<Hit>(args[2],capacity);
        if (!args[3]->IsInt32() || !args[4]->IsNumber() || !args[5]->IsNumber()) throw Bounds{};
        int flags=args[3].As<Int32>()->Value();
        double side=args[4].As<Number>()->Value();
        Hit hit{};
        hit.depth=args[5].As<Number>()->Value();
        bool found=false;
        for (size_t i=0;i<na;i++) {
            const Span &p=a[i];
            if (!p.radius) continue;
            for (size_t j=0;j<nb;j++) {
                const Span &q=b[j];
                if (!q.radius || p.x0>q.x1 || p.x1<q.x0 || p.y0>q.y1 || p.y1<q.y0) continue;
                if ((flags&Layer) ? layer(p,q,flags,hit) : closest(p,q,flags,side,hit)) {
                    hit.first=double(i);
                    hit.second=double(j);
                    found=true;
                }
            }
        }
        if (found) std::memcpy(output,&hit,sizeof hit);
        args.GetReturnValue().Set(found);
    } catch (...) { fail(args.GetIsolate()); }
}
} // namespace contacts
