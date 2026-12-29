#pragma once
#include "js.hpp"
#include "gl_functions.hpp"
#include "gpu_context.hpp"
#include <godot_cpp/classes/image_texture.hpp>

namespace undy {
class Graphics {
 struct Surface {
  godot::Ref<godot::ImageTexture> texture;
  GLuint name=0, fbo=0;
  int w=0,h=0;
  int storage_w=0,storage_h=0;
  bool copy=false, pixel=false;
 };
 GpuContext ctx;
 GLFunctions gl;
 static void simple(Info a);
 static void command(Info a);
 static void present(Info a);
 static void read_color(Info a);
 static void resize(Info a);
 int w=0,h=0,samples=1,max_samples=1;
 GLuint fbo=0,color=0,depth=0;
 int unpack=4,row=0,skipX=0,skipY=0;
 bool flip=false,premultiply=false;
 bool active=false;
 bool ensure(Isolate*);
 std::vector<uint8_t> staging;
 std::unordered_map<std::string,Surface> passes;
 void release(Surface& p);
 bool fit(Surface&,int,int,bool);
 bool allocate(int,int);
 void upload(Info);
public:
 std::string description, error;
 bool init(Isolate* i);
 bool enter();
 void leave();
 void shutdown();
 godot::Ref<godot::ImageTexture> image(const std::string& pass);
 bool pixels(const std::string& pass) const;
 godot::Vector2i world_size()const;
};
}
