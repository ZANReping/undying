#pragma once
#include <string>
#include <cstdint>
namespace undy {
// Own an isolated, shared object context. The two engines must never see
// each other's VAOs, framebuffers, stencil state, programs or buffer binds.
class GpuContext {
 void *driver=nullptr,*api=nullptr,*resolver=nullptr,*display=nullptr,*parent=nullptr,*context=nullptr;
 uintptr_t draw=0,read=0;
 enum Backend {None,Egl,Glx,Wgl,Cgl,Offscreen} backend=None;
public:
 std::string error;
 bool es=false, shared=false;
 bool create();
 bool enter();
 void leave();
 void *lookup(const char *symbol);
 void close();
 ~GpuContext(){close();}
};
}
