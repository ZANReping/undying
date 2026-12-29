// Receiver-space contact shadows for the bedding. The body has thousands
// of probes. Leave the few variable-radius prop and loose-item probes in JS
// so that the same cached body mask can be reused as these objects move.
namespace shadows {
using surfaces::ArrayView;
int nearest(double x) {
    const int a=int(x);
    return a+int(x-a>=.5); // positive coordinates only
}
struct Size {
    int w,h;
    size_t count;
    Size(Local<Value> width,Local<Value> height) {
        if (!width->IsInt32() || !height->IsInt32()) throw Bounds{};
        w=width.As<Int32>()->Value();h=height.As<Int32>()->Value();
        if (w<7 || h<7 || w>4096 || h>4096) throw Bounds{};
        count=size_t(w)*h;
    }
};
void cast(const Args &a) {
    try {
        ArrayView<float> points(a[0]), height(a[3]), compression(a[4]);
        ArrayView<uint32_t> probes(a[1]);
        ArrayView<uint8_t> ink(a[2]), power(a[5]);
        const Size s(a[6],a[7]);
        if (height.count!=s.count || compression.count!=s.count || ink.count!=s.count ||
            power.count!=193 || !a[8]->IsNumber() || !a[9]->IsNumber() || !a[10]->IsNumber()) throw Bounds{};
        const double x0=a[8].As<Number>()->Value(),y0=a[9].As<Number>()->Value();
        const double depth=a[10].As<Number>()->Value();
        for (size_t j=0;j<probes.count;j++) {
            const size_t k=probes.data[j];
            if (k+2>=points.count) throw Bounds{};
            const double z=points.data[k+2];
            if (!(z>= -58. && z<5.)) continue;
            const double u=(points.data[k]-x0)*.5-.5,v=(points.data[k+1]-y0)*.5-.5;
            if (!(u>=0 && v>=0 && u<s.w-1 && v<s.h-1)) continue;
            const int cell=nearest(v)*s.w+nearest(u);
            const double gap=z-height.data[cell]+compression.data[cell]*depth;
            if (!(gap>= -17 && gap<=31)) continue;
            const uint8_t shade=power.data[nearest((gap+17.)*4.)];
            if (!shade) continue;
            const double span=2.95+.041*std::max(0.,gap),limit=span*span;
            const int x1=std::max(0,int(std::ceil(u-span))),x2=std::min(s.w-1,int(u+span));
            const int y1=std::max(0,int(std::ceil(v-span))),y2=std::min(s.h-1,int(v+span));
            for(int y=y1;y<=y2;y++) {
                const double r=limit-(y-v)*(y-v);
                uint8_t *row=ink.data+y*s.w;
                for(int x=x1;x<=x2;x++)
                    if (shade>row[x] && (x-u)*(x-u)<r) row[x]=shade;
            }
        }
    } catch (...) { fail(a.GetIsolate()); }
}
template<bool Vertical>
void blur(const uint8_t *in,uint8_t *out,const Size &s) {
    // Walk continuous rows even for the vertical kernel. Preserve the
    // three-texel guard on each axis maintained by the JS texture.
    const int stride=Vertical?s.w:1,dy=Vertical?3:0,dx=Vertical?0:3;
    for(int y=dy;y<s.h-dy;y++) {
        const uint8_t *row=in+y*s.w;
        uint8_t *dst=out+y*s.w;
        for (int x=dx;x<s.w-dx;x++) {
            dst[x]=uint8_t((4*row[x]+3*(row[x-stride]+row[x+stride])
                +2*(row[x-2*stride]+row[x+2*stride])+row[x-3*stride]+row[x+3*stride]+8)>>4);
        }
    }
}
void filter(const Args &a) {
    try {
        ArrayView<uint8_t> ink(a[0]), previous(a[1]), tmp(a[2]), pixels(a[3]);
        const Size s(a[4],a[5]);
        if (ink.count!=s.count || previous.count!=s.count || tmp.count!=s.count ||
            pixels.count!=s.count) throw Bounds{};
        const bool dirty=std::memcmp(ink.data,previous.data,s.count)!=0;
        if (dirty) {
            std::memmove(previous.data,ink.data,s.count);
            blur<false>(ink.data,tmp.data,s);
            blur<true>(tmp.data,pixels.data,s);
        }
        a.GetReturnValue().Set(dirty);
    } catch (...) { fail(a.GetIsolate()); }
}
} // namespace shadows
