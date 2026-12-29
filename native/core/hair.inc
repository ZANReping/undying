// Pure numeric passes after the existing guide simulation. The scalp shade
// and the strand geometry must use the same frame and the same posed surface.
namespace strands {
using surfaces::ArrayView;

void shade(const Args &args) {
    try {
        ArrayView<float> points(args[0]), repair(args[1]);
        ArrayView<uint32_t> nearIds(args[2]);
        if(nearIds.count%4 || !args[3]->IsBoolean()) throw Bounds{};
        bool shown=args[3]->IsTrue(),dirty=false;
        const auto *p=points.data;
        const auto *ids=nearIds.data;
        for(size_t j=0;j<nearIds.count;j+=4){
            size_t i=ids[j],k=i*3;
            if(i>=repair.count || k+2>=points.count) throw Bounds{};
            double occlusion=0;
            if(shown){
                for(int f=1;f<=3;f++){
                    size_t b=ids[j+f];
                    if(b+2>=points.count) throw Bounds{};
                    double dx=double(p[k])-p[b],dy=double(p[k+1])-p[b+1],dz=double(p[k+2])-p[b+2];
                    double u=std::clamp((std::sqrt(dx*dx+dy*dy+dz*dz)-17.5)/(1.8-17.5),0.,1.);
                    occlusion+=u*u*(3-2*u);
                }
            }
            double v=2+occlusion/3;
            if(std::abs(repair.data[i]-v)>.012||(!shown&&repair.data[i]!=2)){
                repair.data[i]=float(v);
                dirty=true;
            }
        }
        args.GetReturnValue().Set(dirty);
    } catch (...) { fail(args.GetIsolate()); }
}

void pose(const Args &args) {
    try {
        ArrayView<float> points(args[0]),shape(args[2]),center(args[3]),strength(args[4]),
            position(args[7]),normal(args[8]);
        ArrayView<uint32_t> ref(args[1]),ranges(args[5]);
        ArrayView<double> matrix(args[6]);
        size_t count=strength.count;
        if(ref.count!=3*count || center.count!=3*count || shape.count!=9*count ||
           position.count!=9*count || normal.count!=9*count || matrix.count!=16 ||
           ranges.count%2 || !args[9]->IsNumber()) throw Bounds{};
        const double floorZ=args[9].As<Number>()->Value()+.05;
        auto *p=points.data,*s=shape.data,*h=center.data;
        const double *m=matrix.data;
        for(size_t k=0,d=0;k<ref.count;k+=3,d+=9){
            size_t a=ref.data[k],b=ref.data[k+1],c=ref.data[k+2];
            if(std::max({a,b,c})+2>=points.count) throw Bounds{};
            double u=s[d],v=s[d+1],w=1-u-v;
            for(int j=0;j<3;j++)h[k+j]=float(p[a+j]*u+p[b+j]*v+p[c+j]*w);
        }
        for(size_t r=0;r<ranges.count;r+=2){
            size_t start=ranges.data[r],end=ranges.data[r+1];
            if(start>end||end>count) throw Bounds{};
            for(size_t i=start;i<end;i++){
                size_t k=3*i,d=9*i,prev=i==start?k:k-3,next=i+1==end?k:k+3;
                double a=s[d+2],b=s[d+3],c=s[d+4];
                double nx=m[0]*a+m[4]*b+m[8]*c,ny=m[1]*a+m[5]*b+m[9]*c,nz=m[2]*a+m[6]*b+m[10]*c;
                double tx=double(h[next])-h[prev],ty=double(h[next+1])-h[prev+1],tz=double(h[next+2])-h[prev+2];
                double inv=1/std::max(.01,std::sqrt(tx*tx+ty*ty+tz*tz));
                tx*=inv;ty*=inv;tz*=inv;
                double bx=ty*nz-tz*ny,by=tz*nx-tx*nz,bz=tx*ny-ty*nx;
                double size=1/std::max(.08,std::sqrt(bx*bx+by*by+bz*bz));
                bx*=size;by*=size;bz*=size;
                nx=by*tz-bz*ty;ny=bz*tx-bx*tz;nz=bx*ty-by*tx;
                double weight=strength.data[i],width=s[d+5]*weight,rise=s[d+6]*weight;
                double drop=s[d+7]*weight,bow=s[d+8],drape=drop*(.14+.18*std::max(0.,-nz));
                double smooth=i>start&&i+1<end?.18:0;
                auto at=[&](size_t j,double t,double side){
                    return h[k+j]+smooth*(double(h[prev+j])+h[next+j]-2.*h[k+j])+t*drop+side*bow;
                };
                double x=at(0,tx,bx),y=at(1,ty,by),z=at(2,tz,bz)-drape;
                for(int j=-1;j<=1;j++){
                    size_t o=d+size_t(j+1)*3;
                    double riseAt=rise+(j==0?.23:-.096)*width;
                    position.data[o]=float(x+nx*riseAt+bx*j*width);
                    position.data[o+1]=float(y+ny*riseAt+by*j*width);
                    position.data[o+2]=float(std::max(floorZ,z+nz*riseAt+bz*j*width));
                    normal.data[o]=float(nx+.31*bx*j);
                    normal.data[o+1]=float(ny+.31*by*j);
                    normal.data[o+2]=float(nz+.31*bz*j);
                }
            }
        }
    } catch (...) { fail(args.GetIsolate()); }
}
} // namespace strands
