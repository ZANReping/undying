#include "gpu_context.hpp"
#include <cstring>
#if defined(_WIN32)
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#elif defined(__APPLE__)
#include <TargetConditionals.h>
#include <dlfcn.h>
#if TARGET_OS_OSX
#if __has_include(<OpenGL/OpenGL.h>)
#include <OpenGL/OpenGL.h>
#else
// Public CGL ABI for builders which have the Darwin headers but no frameworks.
extern "C" {
using CGLContextObj = struct _CGLContextObject *;
using CGLPixelFormatObj = struct _CGLPixelFormatObject *;
using CGLPixelFormatAttribute = unsigned int;
using GLint = int;
constexpr unsigned kCGLNoError=0,kCGLPFAOpenGLProfile=99,kCGLOGLPVersion_4_1_Core=0x4100,kCGLPFAAccelerated=73;
CGLContextObj CGLGetCurrentContext();
CGLPixelFormatObj CGLGetPixelFormat(CGLContextObj);
int CGLCreateContext(CGLPixelFormatObj,CGLContextObj,CGLContextObj*);
int CGLSetCurrentContext(CGLContextObj);
int CGLChoosePixelFormat(const CGLPixelFormatAttribute*,CGLPixelFormatObj*,GLint*);
void CGLReleasePixelFormat(CGLPixelFormatObj);
void CGLReleaseContext(CGLContextObj);
}
#endif
#else
extern "C" void *undying_eagl_create();
extern "C" void *undying_eagl_current();
extern "C" bool undying_eagl_use(void *);
extern "C" void undying_eagl_close(void *);
#endif
#else
#include <dlfcn.h>
#endif
namespace undy {
#if defined(_WIN32)
using WglProc=PROC(WINAPI*)(LPCSTR);
void* GpuContext::lookup(const char*s){
 void *p=resolver?(void*)reinterpret_cast<WglProc>(resolver)(s):nullptr;
 if((intptr_t)p<=3)return (void*)GetProcAddress((HMODULE)driver,s);
 return p;
}
bool GpuContext::create(){
 driver=LoadLibraryW(L"opengl32.dll");
 if(!driver){error="opengl32 not found";return false;}
 parent=(void*)wglGetCurrentContext();display=(void*)wglGetCurrentDC();resolver=(void*)wglGetProcAddress;
 if(!parent||!display){error="No WGL context. Please use the OpenGL 3 driver.";return false;}
 using CreateFn=HGLRC(WINAPI*)(HDC,HGLRC,const int*);
 auto fn=(CreateFn)lookup("wglCreateContextAttribsARB");
 if(fn){
  int attrs[]={0x2091,3,0x2092,3,0x9126,1,0};
  context=fn((HDC)display,(HGLRC)parent,attrs);
 }
 if(!context){error="Cannot create shared OpenGL 3.3 context";return false;}
 backend=Wgl;shared=true;return true;
}
bool GpuContext::enter(){return wglMakeCurrent((HDC)display,(HGLRC)context)!=0;}
void GpuContext::leave(){wglMakeCurrent((HDC)display,(HGLRC)parent);}
void GpuContext::close(){if(context)wglDeleteContext((HGLRC)context);context=nullptr;if(driver)FreeLibrary((HMODULE)driver);driver=nullptr;}
#elif defined(__APPLE__)
void *GpuContext::lookup(const char*s){return dlsym(RTLD_DEFAULT,s);}
#if TARGET_OS_OSX
bool GpuContext::create(){
 parent=CGLGetCurrentContext();CGLContextObj child=nullptr;
 if(parent&&CGLCreateContext(CGLGetPixelFormat((CGLContextObj)parent),(CGLContextObj)parent,&child)==kCGLNoError){
  context=child;backend=Cgl;shared=true;return true;
 }
 CGLPixelFormatAttribute attrs[]={kCGLPFAOpenGLProfile,(CGLPixelFormatAttribute)kCGLOGLPVersion_4_1_Core,kCGLPFAAccelerated,(CGLPixelFormatAttribute)0};
 CGLPixelFormatObj format=nullptr;GLint n=0;
 if(CGLChoosePixelFormat(attrs,&format,&n)==kCGLNoError){
  CGLCreateContext(format,nullptr,&child);CGLReleasePixelFormat(format);
 }
 if(!child){error="No macOS GL 4.1 device";return false;}
 backend=Offscreen;context=child;return true;
}
bool GpuContext::enter(){return CGLSetCurrentContext((CGLContextObj)context)==kCGLNoError;}
void GpuContext::leave(){CGLSetCurrentContext((CGLContextObj)parent);}
void GpuContext::close(){if(context)CGLReleaseContext((CGLContextObj)context);context=nullptr;}
#else
bool GpuContext::create(){
 es=true;parent=undying_eagl_current();context=undying_eagl_create();
 if(!context){error="iOS OpenGL ES 3.0 context unavailable";return false;}
 backend=Offscreen;return true;
}
bool GpuContext::enter(){return undying_eagl_use(context);}
void GpuContext::leave(){undying_eagl_use(parent);}
void GpuContext::close(){if(context)undying_eagl_close(context);context=nullptr;}
#endif
#else
namespace {
template<class R,class... A> R call(void *lib,const char* sym,A...args){
 auto p=(R (*)(A...))dlsym(lib,sym);
 return p?p(args...):R();
}
}
void* GpuContext::lookup(const char* s) {
 void* p=driver?dlsym(driver,s):nullptr;
 if(!p&&resolver)p=((void*(*)(const char*))resolver)(s);
 return p;
}
bool GpuContext::create(){
#if !defined(__ANDROID__)
 api=dlopen("libGL.so.1",RTLD_LAZY|RTLD_LOCAL);
 if(api&&(parent=call<void*>(api,"glXGetCurrentContext"))){
  driver=api;
  display=call<void*>(api,"glXGetCurrentDisplay");
  draw=call<uintptr_t>(api,"glXGetCurrentDrawable");
  read=call<uintptr_t>(api,"glXGetCurrentReadDrawable");
  resolver=dlsym(api,"glXGetProcAddressARB");
  int screen=0,id=0,count=0;
  call<int>(api,"glXQueryContext",display,parent,0x800C,&screen);
  call<int>(api,"glXQueryContext",display,parent,0x8013,&id);
  int query[]={0x8013,id,0};
  void** list=call<void**>(api,"glXChooseFBConfig",display,screen,query,&count);
  auto fn=(void*(*)(void*,void*,void*,int,const int*))lookup("glXCreateContextAttribsARB");
  if(count&&list&&fn){
   int props[]={0x2091,3,0x2092,3,0x9126,1,0};
   context=fn(display,list[0],parent,1,props);
  }
  if(list)call<int>(api,"XFree",list);
  if(!context){error="Missing shared GLX 3.3 context";return false;}
  backend=Glx;shared=true;return true;
 }
 if(api)dlclose(api);
 api=dlopen("libEGL.so.1",RTLD_LAZY|RTLD_LOCAL);
#else
 api=dlopen("libEGL.so",RTLD_LAZY|RTLD_LOCAL);
#endif
 if(api&&(parent=call<void*>(api,"eglGetCurrentContext"))){
  display=call<void*>(api,"eglGetCurrentDisplay");
  draw=(uintptr_t)call<void*>(api,"eglGetCurrentSurface",0x3059);
  read=(uintptr_t)call<void*>(api,"eglGetCurrentSurface",0x305A);
  resolver=dlsym(api,"eglGetProcAddress");
  int id=0,client=0,count=0;
  call<unsigned>(api,"eglQueryContext",display,parent,0x3028,&id);
  call<unsigned>(api,"eglQueryContext",display,parent,0x3097,&client);
  es=client!=0x30A2;
#if defined(__ANDROID__)
  driver=dlopen("libGLESv3.so",RTLD_LAZY|RTLD_LOCAL);
#else
  driver=dlopen(es?"libGLESv2.so.2":"libGL.so.1",RTLD_LAZY|RTLD_LOCAL);
#endif
  int query[]={0x3028,id,0x3038};
  void* cfg=nullptr;
  call<unsigned>(api,"eglChooseConfig",display,query,&cfg,1,&count);
  int attrs[]={0x3098,3,0x30FB,3,0x3038};
  if(es)attrs[2]=0x3038;
  if(count&&cfg)context=call<void*>(api,"eglCreateContext",display,cfg,parent,attrs);
  if(!context){error="Could not share EGL device";return false;}
  backend=Egl;shared=true;return true;
 }
 error="No current graphics context. Select the OpenGL compatibility renderer.";
 return false;
}
bool GpuContext::enter(){
 if(backend==Glx)return call<int>(api,"glXMakeContextCurrent",display,draw,read,context)!=0;
 if(backend==Egl){
  // Android may replace the window surface on resume without destroying the device.
  if(call<void*>(api,"eglGetCurrentContext")==parent){
   draw=(uintptr_t)call<void*>(api,"eglGetCurrentSurface",0x3059);
   read=(uintptr_t)call<void*>(api,"eglGetCurrentSurface",0x305A);
  }
  return call<unsigned>(api,"eglMakeCurrent",display,(void*)draw,(void*)read,context)!=0;
 }
 return false;
}
void GpuContext::leave(){
 if(backend==Glx)call<int>(api,"glXMakeContextCurrent",display,draw,read,parent);
 else if(backend==Egl)call<unsigned>(api,"eglMakeCurrent",display,(void*)draw,(void*)read,parent);
}
void GpuContext::close(){
 if(context&&backend==Glx){
  auto f=(void(*)(void*,void*))dlsym(api,"glXDestroyContext");if(f)f(display,context);
 }else if(context&&backend==Egl)call<unsigned>(api,"eglDestroyContext",display,context);
 if(driver&&driver!=api)dlclose(driver);
 if(api)dlclose(api);
 api=driver=context=nullptr;
}
#endif
}
