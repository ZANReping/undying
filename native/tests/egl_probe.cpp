// Run on a Linux EGL device or Android before packaging. Exercise the exact
// secondary context, ES 3 framebuffer and shared texture transfer used in-game.
#include "../host/gpu_context.hpp"
#include "../host/shared_fence.hpp"
#include <EGL/egl.h>
#include <cstdio>

#define CHECK(expr) do { if (!(expr)) { std::fprintf(stderr, "FAIL line %d %s EGL=0x%x\n", __LINE__, #expr, eglGetError()); return 1; } } while (0)
int main() {
    using namespace undy;
    constexpr GLenum GL_VERSION=0x1f02, GL_NO_ERROR=0;
    auto display=eglGetDisplay(EGL_DEFAULT_DISPLAY);
    CHECK(display!=EGL_NO_DISPLAY);
    CHECK(eglInitialize(display,nullptr,nullptr));
    CHECK(eglBindAPI(EGL_OPENGL_ES_API));
    EGLint args[]={EGL_SURFACE_TYPE,EGL_PBUFFER_BIT,EGL_RENDERABLE_TYPE,0x0040,
        EGL_BLUE_SIZE,8,EGL_RED_SIZE,8,EGL_GREEN_SIZE,8,EGL_ALPHA_SIZE,8,EGL_NONE};
    EGLint count=0;
    EGLConfig cfg=nullptr;
    CHECK(eglChooseConfig(display,args,&cfg,1,&count) && count==1);
    EGLint dims[]={EGL_WIDTH,64,EGL_HEIGHT,64,EGL_NONE};
    auto surface=eglCreatePbufferSurface(display,cfg,dims);
    CHECK(surface!=EGL_NO_SURFACE);
    EGLint context_args[]={EGL_CONTEXT_CLIENT_VERSION,3,EGL_NONE};
    auto parent=eglCreateContext(display,cfg,EGL_NO_CONTEXT,context_args);
    CHECK(parent!=EGL_NO_CONTEXT);
    CHECK(eglMakeCurrent(display,surface,surface,parent));
    GpuContext ctx;
    CHECK(ctx.create() && ctx.shared && ctx.es);
    GLFunctions g;
    CHECK(g.resolve([&](const char *name) {return ctx.lookup(name);}));
    std::printf("DEVICE %s %s\n",g.GetString(GL_VERSION),g.GetString(GL_RENDERER));
    GLuint texture=0;
    g.GenTextures(1,&texture);
    g.BindTexture(GL_TEXTURE_2D,texture);
    g.TexImage2D(GL_TEXTURE_2D,0,GL_RGBA8,64,64,0,GL_RGBA,GL_UNSIGNED_BYTE,nullptr);
    auto readDone=publish_changes(g,ctx.shared);
    CHECK(readDone);
    CHECK(ctx.enter());
    consume_changes(g,readDone);
    CHECK(eglGetCurrentContext()!=parent);
    GLuint buffers[2]={}, target=0;
    g.GenFramebuffers(2,buffers);
    g.BindFramebuffer(GL_FRAMEBUFFER,buffers[0]);
    g.GenRenderbuffers(1,&target);
    g.BindRenderbuffer(GL_RENDERBUFFER,target);
    GLint samples=0;
    g.GetIntegerv(GL_MAX_SAMPLES,&samples);
    g.RenderbufferStorageMultisample(GL_RENDERBUFFER,samples>4?4:samples,GL_RGBA8,64,64);
    g.FramebufferRenderbuffer(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_RENDERBUFFER,target);
    CHECK(g.CheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE);
    g.ClearColor(.25f,.5f,.75f,1);
    g.Clear(GL_COLOR_BUFFER_BIT);
    g.BindFramebuffer(GL_DRAW_FRAMEBUFFER,buffers[1]);
    g.FramebufferTexture2D(GL_DRAW_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_TEXTURE_2D,texture,0);
    CHECK(g.CheckFramebufferStatus(GL_DRAW_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE);
    g.BlitFramebuffer(0,0,64,64,0,0,64,64,GL_COLOR_BUFFER_BIT,GL_NEAREST);
    CHECK(g.GetError()==GL_NO_ERROR);
    auto drawDone=publish_changes(g,ctx.shared);
    CHECK(drawDone);
    ctx.leave();
    consume_changes(g,drawDone);
    CHECK(eglGetCurrentContext()==parent);
    GLuint fbo=0;
    g.GenFramebuffers(1,&fbo);
    g.BindFramebuffer(GL_FRAMEBUFFER,fbo);
    g.FramebufferTexture2D(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_TEXTURE_2D,texture,0);
    CHECK(g.CheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE);
    unsigned char rgba[4]={};
    g.ReadPixels(32,32,1,1,GL_RGBA,GL_UNSIGNED_BYTE,rgba);
    std::printf("Shared RGBA %u %u %u %u\n",rgba[0],rgba[1],rgba[2],rgba[3]);
    CHECK(rgba[0]>=63 && rgba[0]<=65 && rgba[1]>=127 && rgba[1]<=129 && rgba[2]>=190 && rgba[2]<=192 && rgba[3]==255);
    CHECK(g.GetError()==GL_NO_ERROR);
    g.DeleteFramebuffers(1,&fbo);
    g.DeleteTextures(1,&texture);
    ctx.close();
    eglMakeCurrent(display,EGL_NO_SURFACE,EGL_NO_SURFACE,EGL_NO_CONTEXT);
    eglDestroyContext(display,parent);
    eglDestroySurface(display,surface);
    eglTerminate(display);
    std::puts("EGL 3 shared framebuffer PASS");
}
