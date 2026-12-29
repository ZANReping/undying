// Secondary geometry lives outside the avatar pool. V8 guarantees that
// the argument handles stay live until the callback returns. No calls
// into JS or shared buffers are allowed while these views are in use.
namespace surfaces {
template<class T>
struct ArrayView {
    T *data;
    size_t count;
    explicit ArrayView(Local<Value> value) {
        bool valid=false;
        if constexpr (std::is_same_v<T,uint8_t>) valid=value->IsUint8Array();
        if constexpr (std::is_same_v<T,float>) valid=value->IsFloat32Array();
        if constexpr (std::is_same_v<T,double>) valid=value->IsFloat64Array();
        if constexpr (std::is_same_v<T,uint32_t>) valid=value->IsUint32Array();
        if constexpr (std::is_same_v<T,uint16_t>) valid=value->IsUint16Array();
        if (!valid) throw Bounds{};
        auto view=value.As<ArrayBufferView>();
        auto buffer=view->Buffer();
        if (buffer->WasDetached() || buffer->IsSharedArrayBuffer()) throw Bounds{};
        count=view->ByteLength()/sizeof(T);
        data=count ? reinterpret_cast<T*>(static_cast<uint8_t*>(buffer->Data())+view->ByteOffset()) : nullptr;
    }
};

template<class Index>
bool accumulate(ArrayView<float> positions, ArrayView<float> normals, ArrayView<Index> faces) {
    size_t size=positions.count;
    if (!size || size%3 || size!=normals.count || faces.count%3) return false;
    auto p=positions.data, n=normals.data;
    std::memset(n,0,size*sizeof(float));
    auto add=[n](size_t k,double x,double y,double z) {
        n[k]+=x;
        n[k+1]+=y;
        n[k+2]+=z;
    };
    const size_t vertices=size/3;
    for (size_t i=0;i<faces.count;i+=3) {
        size_t a=faces.data[i], b=faces.data[i+1], c=faces.data[i+2];
        if (a>=vertices || b>=vertices || c>=vertices) return false;
        a*=3;b*=3;c*=3;
        double x=double(p[c])-p[b], y=double(p[c+1])-p[b+1], z=double(p[c+2])-p[b+2];
        double u=double(p[a])-p[b], v=double(p[a+1])-p[b+1], w=double(p[a+2])-p[b+2];
        double nx=y*w-z*v, ny=z*u-x*w, nz=x*v-y*u;
        add(a,nx,ny,nz);
        add(b,nx,ny,nz);
        add(c,nx,ny,nz);
    }
    for (size_t k=0;k<size;k+=3) {
        double x=n[k], y=n[k+1], z=n[k+2], length=std::sqrt(x*x+y*y+z*z);
        double inv=length>0 ? 1/length : 1;
        n[k]=x*inv;
        n[k+1]=y*inv;
        n[k+2]=z*inv;
    }
    return true;
}

void normals(const Args &args) {
    try {
        ArrayView<float> pos(args[0]), norm(args[1]);
        bool done=args[2]->IsUint16Array()
            ? accumulate(pos,norm,ArrayView<uint16_t>(args[2]))
            : accumulate(pos,norm,ArrayView<uint32_t>(args[2]));
        args.GetReturnValue().Set(done);
    } catch (...) { args.GetReturnValue().Set(false); }
}

// Apply the same fold and inverse-transpose normal map as kneePress in
// collision.js to all vertices within the current material interval.
void fold(const Args &args) {
    try {
        ArrayView<float> pos(args[0]), norm(args[1]), bind(args[2]);
        ArrayView<uint32_t> indices(args[3]);
        ArrayView<double> frame(args[4]), loads(args[5]);
        if (pos.count!=norm.count || pos.count!=bind.count || frame.count!=14 || loads.count<172)
            throw Bounds{};
        const double *o=frame.data, *a=loads.data;
        const double xx=o[3], xy=o[4], xz=o[5], yx=o[6], yy=o[7], yz=o[8];
        const double zx=o[9], zy=o[10], zz=o[11], compact=o[12], span=o[13];
        for (size_t j=0;j<indices.count;j++) {
            size_t at=indices.data[j];
            if (pos.count<3 || at>pos.count-3) throw Bounds{};
            if (std::fabs(double(bind.data[at+1])-392)>=span) continue;
            float *p=pos.data+at, *n=norm.data+at;
            double u=p[0]-o[0], v=p[1]-o[1], w=p[2]-o[2];
            double y=u*yx+v*yy+w*yz;
            if (!(y<85)) continue;
            int i=y>0 ? static_cast<int>(y) : 0, r=i*2;
            double dm=a[r+2]-a[r], db=a[r+3]-a[r+1];
            double m=a[r]+(y-i)*dm, b=a[r+1]+(y-i)*db;
            double t=contacts::unit((44-y)/31), shrink=compact*t*t*(3-2*t);
            if (!m && !b && !shrink) continue;
            double x=u*xx+v*xy+w*xz, z=u*zx+v*zy+w*zz;
            double l=x-m, h=x+m, L=std::sqrt(l*l+4.41), H=std::sqrt(h*h+4.41);
            double g=contacts::unit((std::fabs(x)-15)/22), k=.465*(1-.095*g*g*(3-2*g));
            double dk=-.465*.095*6*g*(1-g)*(x<0?-1:x>0?1:x)/22, A=1+.13*b-shrink, X=x+k*(L-H);
            double a0=contacts::unit((y-10)/12), a1=contacts::unit((46-y)/24);
            double up=a0*a0*(3-2*a0), down=a1*a1*(3-2*a1);
            double g0=std::max(0.,1-x*x/209), gather=compact*up*down*g0;
            double B=1+b-gather*g0, dx=X*A-x, dz=z*(B-1);
            p[0]+=xx*dx+zx*dz;
            p[1]+=xy*dx+zy*dz;
            p[2]+=xz*dx+zz*dz;
            double nx=n[0]*xx+n[1]*xy+n[2]*xz, nz=n[0]*zx+n[1]*zy+n[2]*zz;
            double dB=db-compact*g0*g0*(.5*a0*(1-a0)*down-.25*a1*(1-a1)*up);
            double fz=nz/B, fx=(nx-fz*z*4*x*gather/209)/((1+k*(l/L-h/H)+dk*(L-H))*A);
            double fy=fx*(k*(l/L+h/H)*dm*A-X*(.13*db+compact*6*t*(1-t)/31))-fz*z*dB;
            double ax=n[0]+(xx*(fx-nx)+yx*fy+zx*(fz-nz));
            double ay=n[1]+(xy*(fx-nx)+yy*fy+zy*(fz-nz));
            double az=n[2]+(xz*(fx-nx)+yz*fy+zz*(fz-nz));
            double inv=1/std::sqrt(std::max(1e-14,ax*ax+ay*ay+az*az));
            n[0]=ax*inv;
            n[1]=ay*inv;
            n[2]=az*inv;
        }
    } catch (...) { fail(args.GetIsolate()); }
}
} // namespace surfaces
