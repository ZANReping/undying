// Wrist and palm deformation share the exact row interpolation, pad
// pressure and metacarpal transform used for physical touch probes.
struct HandKernels : Kernels {
    using Kernels::Kernels;
    void palm() {
        auto count=number<uint32_t>(5);
        auto p=view<float>(0).range(3ull*count);
        auto placed=view<float>(1);
        auto table=view<SkinRow>(2);
        auto matrix=view<double>(3);
        auto points=view<ArmProbe>(4);
        auto dir=number<int>(6);
        for (uint32_t i=0;i<count;i++) {
            auto q=armPoint(points+i,table,placed,matrix,dir);
            p[3*i]=q.x;
            p[3*i+1]=q.y;
            p[3*i+2]=q.z;
        }
    }
    void digits() {
        auto count=number<uint32_t>(3);
        auto p=view<float>(0).range(3ull*count);
        auto placed=view<float>(1).range(3ull*count);
        auto r=view<SkinRow>(2)[283];
        for (uint32_t i=0;i<3*count;i+=3) {
            double lx=placed[i],lz=placed[i+2],dy=263+double(placed[i+1])-283;
            double dx=lx*r.ct-lz*r.st,dz=lx*r.st+lz*r.ct,tilt=r.sp*dz-r.cp*dy;
            p[i]=r.x+r.c*dx+r.s*tilt;
            p[i+1]=r.y+r.s*dx-r.c*tilt;
            p[i+2]=r.z+r.cp*dz+r.sp*dy;
        }
    }
    static void bind(Pool &pool,v8::Local<v8::Object> target) {
        pool.add(target,"posePalm",7,[](const Args &args) {
            invoke<HandKernels>(args,[](HandKernels &call){call.palm();});
        });
        pool.add(target,"poseDigits",4,[](const Args &args) {
            invoke<HandKernels>(args,[](HandKernels &call){call.digits();});
        });
    }
};
