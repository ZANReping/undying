// Residual cloth displacement. Each binding holds the offset in the visible
// Float32 position stream and two offsets in the panel's sparse node grid.
// The second row of the interpolation cell is one grid stride further down.
// Save before applying, restore on the next pass before any pose computation.
namespace fabric {
using surfaces::ArrayView;
void panel(const Args &args) {
    try {
        ArrayView<float> positions(args[0]), before(args[2]);
        ArrayView<uint32_t> ids(args[1]);
        if (ids.count%3 || ids.count!=before.count || positions.count%3) throw Bounds{};
        const uint32_t *bind=ids.data;
        float *base=before.data,*p=positions.data;
        if (args.Length()==3) {
            for(size_t j=0;j<ids.count;j+=3) {
                size_t k=bind[j];
                if (k+2>=positions.count) throw Bounds{};
                std::memcpy(p+k,base+j,3*sizeof(float));
            }
            return;
        }
        ArrayView<float> factors(args[3]), nodes(args[4]);
        ArrayView<double> rect(args[6]);
        if (factors.count!=ids.count/3*4 || rect.count!=4 || !args[5]->IsUint32() ||
            !args[7]->IsBoolean() || !args[8]->IsNumber()) throw Bounds{};
        const size_t stride=args[5].As<Uint32>()->Value();
        const bool mattress=args[7]->IsTrue();
        const double floor=args[8].As<Number>()->Value()+.12;
        const double *r=rect.data;
        const float *w=factors.data,*x=nodes.data;
        for(size_t j=0,i=0;j<ids.count;j+=3,i+=4) {
            const size_t k=bind[j],a=bind[j+1],b=bind[j+2],c=a+stride,d=b+stride;
            if (k+2>=positions.count || std::max(c,d)+2>=nodes.count) throw Bounds{};
            std::memcpy(base+j,p+k,3*sizeof(float));
            const double px=p[k],py=p[k+1],pz=p[k+2];
            const double u=w[i],v=w[i+1],s=w[i+2],t=w[i+3];
            // Preserve evaluation order. x and y add each term to the
            // coordinate; z first accumulates an independent offset.
            p[k]=float(px+u*x[a]+v*x[b]+s*x[c]+t*x[d]);
            p[k+1]=float(py+u*x[a+1]+v*x[b+1]+s*x[c+1]+t*x[d+1]);
            const double dz=u*x[a+2]+v*x[b+2]+s*x[c+2]+t*x[d+2];
            const bool bed=mattress && pz< -22 && pz> -36 &&
                std::abs(px-r[0])<r[1] && std::abs(py-r[2])<r[3];
            p[k+2]=float(pz+std::max(std::min(0.0,(bed?-25.6:floor)-pz),dz));
        }
    } catch (...) { fail(args.GetIsolate()); }
}
} // namespace fabric
