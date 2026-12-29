// Straight rows at the clavicle and proximal humerus. Unlike a limb shaft,
// this domain blends with pressure on the torso. The join weight is a bind
// property, while the two translated surfaces move and collide every tick.
#ifdef SOLVER_V8_MATH
namespace shoulders {
using surfaces::ArrayView;
inline double lerp(double a,double b,double t) { return a+(b-a)*t; }
inline double smooth(double a,double b,double x) {
    const double t=std::clamp((x-a)/(b-a),0.0,1.0);
    return t*t*(3.0-2.0*t);
}
void pose(const Args &args) {
    try {
        ArrayView<float> pos(args[0]), norm(args[1]), rest(args[2]), src(args[3]), local(args[4]);
        ArrayView<double> table(args[5]), data(args[6]), frame(args[9]);
        ArrayView<float> left(args[7]), right(args[8]);
        if (pos.count!=norm.count || pos.count!=rest.count || pos.count%3 || src.count%8 ||
            local.count%3 || table.count%19 || table.count<38 || data.count%10 || frame.count!=12 ||
            !left.count || left.count!=right.count || frame.data[10]!=left.count-1) throw Bounds{};
        const size_t count=std::min({pos.count/3,src.count/8,local.count/3});
        const double *p=frame.data;
        const double tc=p[0],ts=p[1],breath=p[2];
        for(size_t j=0;j<data.count;j+=10) {
            const double *v=data.data+j;
            if (!(v[0]>=0 && v[0]<count && v[1]>=0 && v[1]<table.count/19-1 &&
                  v[3]>=0 && v[3]<left.count)) throw Bounds{};
            const size_t i=size_t(v[0]),h=size_t(v[1]),idx=size_t(v[3]);
            if (i!=v[0] || h!=v[1] || idx!=v[3]) throw Bounds{};
            const size_t k=i*3;
            const double *r=table.data+h*19;
            const double a=src.data[8*i+5],b=-double(src.data[8*i+6]),c=src.data[8*i+7];
            const double x=local.data[k],z=local.data[k+2],offset=local.data[k+1];
            const double sq=(x<0?r[13]:r[14])*std::min(1.,std::abs(x)/10.);
            const double lx=(x*r[12]+(x<0?-1.:x>0?1.:x)*sq)*(1.+r[15]*.38);
            const double lz=z*(r[12]-r[15]-.025*sq)+r[16];
            const double dx=lx*r[10]-lz*r[11],dz=lx*r[11]+lz*r[10];
            const double tilt=r[9]*dz-r[8]*0.;
            double X=lerp(r[0],r[19],v[2])+r[6]*dx+r[7]*tilt;
            double Y=lerp(r[1],r[20],v[2])+r[7]*dx-r[6]*tilt;
            double Z=lerp(r[2],r[21],v[2])+r[8]*dz+r[9]*0.;
            const double co=offset?v8::base::ieee754::fdlibm_cos(offset+r[5]):r[10];
            const double si=offset?v8::base::ieee754::fdlibm_sin(offset+r[5]):r[11];
            const double nx=a*co-c*si,nz=a*si+c*co,ny=r[9]*nz-r[8]*b;
            double A=nx*r[6]+r[7]*ny,B=nx*r[7]-r[6]*ny,C=r[9]*b+r[8]*nz;
            const double w=v[9];
            if (w!=1.) {
                const bool negative=rest.data[k]<0;
                const float *pad=negative?left.data:right.data;
                const double pressure=lerp(pad[idx],pad[std::min(idx+1,left.count-1)],v[4]);
                const double width=v[5]+(negative?-1.:1.)*pressure*v[6];
                const double y=v[7],q=v[8];
                X=lerp(314.+tc*width-ts*y*q+p[3],X,w);
                Y=lerp(230.+y*tc+ts*width*q+p[4],Y,w);
                Z=lerp(rest.data[k+2]*(.94+.024*breath*q)+3.+q*(2.+breath)+p[5],Z,w);
                A=lerp(tc*a-ts*b,A,w);B=lerp(ts*a+tc*b,B,w);C=lerp(c,C,w);
            }
            if (p[11] && Z< -24. && Z> -51.) {
                const double edge=std::max(std::abs(X-p[6])-p[7],std::abs(Y-p[8])-p[9]);
                if (edge<0) {
                    const double falloff=smooth(-51.,-32.,Z)*smooth(0.,-9.,edge);
                    Z=lerp(Z,-24.-5.*v8::base::ieee754::tanh((-24.-Z)/5.),falloff);
                }
            }
            pos.data[k]=float(X);pos.data[k+1]=float(Y);pos.data[k+2]=float(Z);
            norm.data[k]=float(A);norm.data[k+1]=float(B);norm.data[k+2]=float(C);
        }
    } catch (...) { fail(args.GetIsolate()); }
}
} // namespace shoulders
#endif
