// Godot uses Metal/ANGLE on recent iOS. EAGL has a distinct namespace, so
// the game uses the explicit resolve/read path even if a context is active.
#if __has_include(<OpenGLES/EAGL.h>)
#import <OpenGLES/EAGL.h>
#else
__attribute__((objc_root_class))
@interface EAGLContext
+ (id)alloc;
- (id)initWithAPI:(unsigned long)api;
+ (EAGLContext*)currentContext;
+ (bool)setCurrentContext:(EAGLContext*)context;
- (oneway void)release;
@end
constexpr unsigned long kEAGLRenderingAPIOpenGLES3=3;
#endif

extern "C" void *undying_eagl_create() {
 return (void *)[[EAGLContext alloc] initWithAPI:kEAGLRenderingAPIOpenGLES3];
}
extern "C" void *undying_eagl_current() {
 return (void *)[EAGLContext currentContext];
}
extern "C" bool undying_eagl_use(void *context) {
 return [EAGLContext setCurrentContext:(EAGLContext*)context];
}
extern "C" void undying_eagl_close(void *context) {
 if ([EAGLContext currentContext]==(EAGLContext*)context)
  [EAGLContext setCurrentContext:(EAGLContext*)0];
 [(EAGLContext*)context release];
}
