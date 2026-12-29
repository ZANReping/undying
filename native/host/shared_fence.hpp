#pragma once
#include "gl_functions.hpp"

namespace undy {
// A shared GL name does not order writes against reads submitted to a
// different context. Queue the wait on the GPU, never on the UI thread.
// The unshared iOS transfer already synchronizes through glReadPixels.
inline GLsync publish_changes(GLFunctions& gl,bool shared){
 if(!gl.Flush)return nullptr;
 GLsync sync=nullptr;
 if(shared&&gl.FenceSync&&gl.WaitSync&&gl.DeleteSync)
  sync=gl.FenceSync(GL_SYNC_GPU_COMMANDS_COMPLETE,0);
 gl.Flush();
 return sync;
}
inline void consume_changes(GLFunctions& gl,GLsync sync){
 if(!sync)return;
 gl.WaitSync(sync,0,~GLuint64(0));
 gl.DeleteSync(sync);
}
}
