#include "graphics.hpp"
#include "shared_fence.hpp"
#include <godot_cpp/classes/rendering_server.hpp>
#include <godot_cpp/classes/image.hpp>
#include <godot_cpp/variant/utility_functions.hpp>
#include <godot_cpp/classes/file_access.hpp>

// Decode immutable scan maps straight into the transfer buffer. Use the same
// pinned STB decoder as PlutoVG but avoid creating 64 MiB canvas surfaces,
// premultiplying pixels twice and retaining them on the JS heap.
#define STB_IMAGE_STATIC
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_JPEG
#define STBI_NO_STDIO
#define STBI_NO_HDR
#define STBI_NO_LINEAR
#define STBI_MAX_DIMENSIONS 4096
#include <../source/plutovg-stb-image.h>

namespace undy {
using Image=godot::Image;
using ImageTexture=godot::ImageTexture;
namespace {
inline const char *cstring(const GLubyte *s){return s?(const char*)s:"";}
bool valid_size(int w,int h){return w>=1&&h>=1&&w<=16384&&h<=16384&&uint64_t(w)*h<=67108864;}
}
bool Graphics::init(Isolate *i){
 if(!ctx.create()){error=ctx.error;return false;}
 if(!enter()){error="OpenGL context unavailable";return false;}
 if(!gl.resolve([this](const char*s){return ctx.lookup(s);})){
  error="OpenGL 3.3 / OpenGL ES 3.0 required";leave();return false;
 }
 auto &g=gl;
 description=std::string(cstring(g.GetString(GL_RENDERER)))+" · "+cstring(g.GetString(0x1f02));
 int max=0;g.GetIntegerv(GL_MAX_SAMPLES,&max);
 samples=max_samples=std::min(4,std::max(max,1));
 if(!ctx.es)g.Enable(0x8642); // GL_PROGRAM_POINT_SIZE
 i->SetData(1,this);
 expose(i,"__gfx",command,this);expose(i,"__resizeGL",resize,this);
 expose(i,"__present",present,this);expose(i,"__readPixel",read_color,this);
 expose(i,"__beginPass",begin_pass,this);
 auto calls=v8::Object::New(i);
 auto a=i->GetCurrentContext();
 auto names=get(i,a->Global(),"__names").As<v8::Array>();
 for(uint32_t k=0;k<names->Length();k++){
  auto name=names->Get(a,k).ToLocalChecked().As<v8::String>();
  auto fn=v8::Function::New(a,simple,v8::Int32::New(i,k)).ToLocalChecked();
  fn->SetName(name);calls->Set(a,name,fn).Check();
 }
 set(i,a->Global(),"__glCalls",calls);
 leave();
 return true;
}
bool Graphics::enter(){
 if(active)return true;
 // Finish sampling the previous frame before using it as a draw target.
 GLsync sync=ctx.shared?publish_changes(gl,true):nullptr;
 active=ctx.enter();
 if(active)consume_changes(gl,sync);
 else if(sync)gl.DeleteSync(sync);
 return active;
}
// Simulation-only ticks, menu updates and save reads do not need a GPU
// context. Switch lazily on the first GL call and restore the engine's
// context once, when the script yields back to Godot.
bool Graphics::ensure(Isolate *isolate){
 if(active||enter())return true;
 fail(isolate,"Unable to make the rendering device current");
 return false;
}
void Graphics::leave(){
 if(!active)return;
 GLsync sync=publish_changes(gl,ctx.shared);
 ctx.leave();active=false;
 consume_changes(gl,sync);
}
void Graphics::release(Surface& p){
 drop_target(p);
 if(p.fbo)gl.DeleteFramebuffers(1,&p.fbo);
 if(p.copy&&p.name)gl.DeleteTextures(1,&p.name);
 p.name=p.fbo=0;p.copy=false;
}
void Graphics::shutdown(){
 if(gl.DeleteFramebuffers&&enter()){
  for(auto& pair:passes)release(pair.second);
  if(fbo)gl.DeleteFramebuffers(1,&fbo);
  if(color)gl.DeleteRenderbuffers(1,&color);
  if(depth)gl.DeleteRenderbuffers(1,&depth);
  leave();
 }
 passes.clear();
 ctx.close();
}
bool Graphics::allocate(int x,int y,bool fallback){
 if(!valid_size(x,y))return false;
 if(w==x&&h==y&&(!fallback||!compact))return true;
 w=x;h=y;
 // The staging FBO must be complete between passes, but on a shared
 // context it only needs full-size storage if a direct attachment fails.
 compact=!fallback&&ctx.shared&&(samples==1||(attach_ms&&store_ms));
 if(compact)x=y=1;
 auto &g=gl;
 if(!fbo){g.GenFramebuffers(1,&fbo);g.GenRenderbuffers(1,&color);g.GenRenderbuffers(1,&depth);}
 g.BindFramebuffer(GL_FRAMEBUFFER,fbo);
 for(;;){
  for(int k=0;k<2;k++){
   GLuint r=k?depth:color;GLenum t=k?GL_DEPTH24_STENCIL8:GL_RGBA8;
   g.BindRenderbuffer(GL_RENDERBUFFER,r);
   if(samples>1)g.RenderbufferStorageMultisample(GL_RENDERBUFFER,samples,t,x,y);
   else g.RenderbufferStorage(GL_RENDERBUFFER,t,x,y);
   g.FramebufferRenderbuffer(GL_FRAMEBUFFER,k?GL_DEPTH_STENCIL_ATTACHMENT:GL_COLOR_ATTACHMENT0,GL_RENDERBUFFER,r);
  }
  if(g.CheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE)break;
  if(samples==1)return false;
  samples=1;
 }
 g.BindRenderbuffer(GL_RENDERBUFFER,0);
 return true;
}
bool Graphics::fit(Surface& p,int w,int h,bool adaptive){
 if(!valid_size(w,h))return false;
 if(p.w==w&&p.h==h&&p.fbo)return true;
 // Only the main view changes resolution while dragging. Retain its
 // shared allocation through temporary reductions. Resizing the window,
 // turning the device, switching to a much smaller preset or copying to
 // a non-GL compositor still takes the exact-size path.
 if(adaptive&&p.fbo&&!p.copy&&w<=p.storage_w&&h<=p.storage_h&&
    int64_t(w)*h*2>=int64_t(p.storage_w)*p.storage_h&&
    std::abs(int64_t(w)*p.storage_h-int64_t(h)*p.storage_w)<=2*std::max(p.storage_w,p.storage_h)){
  p.w=w;p.h=h;return true;
 }
 release(p);
 // Godot creates the UI texture on its own context. Reuse that exact
 // allocation as a framebuffer attachment, leaving pixels on the GPU.
 leave();
 auto im=Image::create_empty(w,h,false,Image::FORMAT_RGBA8);
 auto target=ImageTexture::create_from_image(im);
 p.texture=target;p.w=p.storage_w=w;p.h=p.storage_h=h;
 auto *rs=godot::RenderingServer::get_singleton();
 p.name=ctx.shared?GLuint(rs->texture_get_native_handle(target->get_rid())):0;
 if(!enter())return false;
 auto &g=gl;
 if(!p.name){
  p.copy=true;
  GLint prev;g.GetIntegerv(GL_TEXTURE_BINDING_2D,&prev);
  g.GenTextures(1,&p.name);g.BindTexture(GL_TEXTURE_2D,p.name);
  g.TexImage2D(GL_TEXTURE_2D,0,GL_RGBA8,w,h,0,GL_RGBA,GL_UNSIGNED_BYTE,nullptr);
  g.TexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MIN_FILTER,GL_LINEAR);
  g.BindTexture(GL_TEXTURE_2D,prev);
 }
 g.GenFramebuffers(1,&p.fbo);
 g.BindFramebuffer(GL_FRAMEBUFFER,p.fbo);
 g.FramebufferTexture2D(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_TEXTURE_2D,p.name,0);
 return g.CheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE;
}
void Graphics::drop_target(Surface& p){
 if(p.render)gl.DeleteFramebuffers(1,&p.render);
 if(p.depth)gl.DeleteRenderbuffers(1,&p.depth);
 p.render=p.depth=0;p.render_samples=0;
}
// Render directly into the shared texture. Keep the read FBO separate:
// on tile GPUs the multisample extension resolves when leaving the draw FBO.
bool Graphics::bind_target(Surface& p){
 if(p.copy||!ctx.shared||(samples>1&&(!attach_ms||!store_ms)))return false;
 auto& g=gl;
 if(p.render_samples!=samples){
  drop_target(p);
  p.render_samples=samples;
  GLint prev=0;g.GetIntegerv(GL_RENDERBUFFER_BINDING,&prev);
  g.GenFramebuffers(1,&p.render);
  g.BindFramebuffer(GL_FRAMEBUFFER,p.render);
  g.GenRenderbuffers(1,&p.depth);
  g.BindRenderbuffer(GL_RENDERBUFFER,p.depth);
  if(samples==1){
   g.RenderbufferStorage(GL_RENDERBUFFER,GL_DEPTH24_STENCIL8,p.storage_w,p.storage_h);
   g.FramebufferTexture2D(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_TEXTURE_2D,p.name,0);
  }else{
   store_ms(GL_RENDERBUFFER,samples,GL_DEPTH24_STENCIL8,p.storage_w,p.storage_h);
   attach_ms(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_TEXTURE_2D,p.name,0,samples);
  }
  g.FramebufferRenderbuffer(GL_FRAMEBUFFER,GL_DEPTH_STENCIL_ATTACHMENT,GL_RENDERBUFFER,p.depth);
  g.BindRenderbuffer(GL_RENDERBUFFER,prev);
  if(g.CheckFramebufferStatus(GL_FRAMEBUFFER)!=GL_FRAMEBUFFER_COMPLETE){
   g.BindFramebuffer(GL_FRAMEBUFFER,fbo);
   drop_target(p);
   p.render_samples=samples; // Do not retry unsupported formats on every frame.
   return false;
  }
 }else if(p.render)g.BindFramebuffer(GL_FRAMEBUFFER,p.render);
 direct=p.render;
 return direct!=0;
}
void Graphics::begin_pass(Info a){
 auto& d=receiver<Graphics>(a);auto*i=a.GetIsolate();
 if(!d.ctx.shared||(d.samples>1&&(!d.attach_ms||!d.store_ms)))return;
 int w=iv(a,1),h=iv(a,2);
 if(!d.ensure(i))return;
 if(!iv(a,3)&&!iv(a,4)&&valid_size(w,h)&&w<=d.w&&h<=d.h){
  auto pass=utf(i,a[0]);auto& p=d.passes[pass];
  if(!d.fit(p,w,h,pass=="world")){fail(i,"Cannot prepare "+pass);return;}
  if(d.bind_target(p))return;
 }
 if(!d.allocate(d.w,d.h,true)){fail(i,"Cannot prepare staging framebuffer");return;}
 d.gl.BindFramebuffer(GL_FRAMEBUFFER,d.fbo);
}
void Graphics::present(Info a){
 auto& d=receiver<Graphics>(a);auto& g=d.gl;auto*i=a.GetIsolate();
 if(!d.ensure(i))return;
 auto pass=utf(i,a[0]);auto &p=d.passes[pass];
 int w=iv(a,1),h=iv(a,2),x=iv(a,5),y=iv(a,6);
 if(!valid_size(w,h)||x<0||y<0||x+w>d.w||y+h>d.h){
  fail(i,"Invalid viewport "+pass+" "+std::to_string(w)+"x"+std::to_string(h)+" vs "+std::to_string(d.w)+"x"+std::to_string(d.h));return;
 }
 p.pixel=a[4]->BooleanValue(i);
 if(d.direct){
  if(d.direct!=p.render||w!=p.w||h!=p.h||x||y){
   fail(i,"Unexpected viewport change during "+pass);return;
  }
  // Only the color is sampled by Godot. Discard transient attachments
  // before the switch so tiled renderers need not store them to RAM.
  if(d.ctx.es&&g.InvalidateFramebuffer){
   const GLenum transient[]={GL_DEPTH_ATTACHMENT,GL_STENCIL_ATTACHMENT};
   g.InvalidateFramebuffer(GL_FRAMEBUFFER,2,transient);
  }
  g.BindFramebuffer(GL_FRAMEBUFFER,d.fbo);
  d.direct=0;
  return;
 }
 if(!d.fit(p,w,h,pass=="world")){fail(i,"UI target unavailable for "+pass);return;}
 GLint scissor=0;g.GetIntegerv(GL_SCISSOR_TEST,&scissor);
 if(scissor)g.Disable(GL_SCISSOR_TEST);
 g.BindFramebuffer(GL_READ_FRAMEBUFFER,d.fbo);
 g.BindFramebuffer(GL_DRAW_FRAMEBUFFER,p.fbo);
 g.BlitFramebuffer(x,y,x+w,y+h,0,0,w,h,GL_COLOR_BUFFER_BIT,GL_NEAREST);
 if(d.ctx.es&&g.InvalidateFramebuffer){
  const GLenum transient[]={GL_COLOR_ATTACHMENT0,GL_DEPTH_ATTACHMENT,GL_STENCIL_ATTACHMENT};
  g.InvalidateFramebuffer(GL_READ_FRAMEBUFFER,3,transient);
 }
 if(p.copy){
  g.BindFramebuffer(GL_READ_FRAMEBUFFER,p.fbo);
  godot::PackedByteArray pixels;pixels.resize(size_t(w)*h*4);
  g.ReadPixels(0,0,w,h,GL_RGBA,GL_UNSIGNED_BYTE,pixels.ptrw());
  d.leave();
  p.texture->update(Image::create_from_data(w,h,false,Image::FORMAT_RGBA8,pixels));
  if(!d.ensure(i))return;
 }
 g.BindFramebuffer(GL_FRAMEBUFFER,d.fbo);
 if(scissor)g.Enable(GL_SCISSOR_TEST);
}
void Graphics::read_color(Info a){
 auto& d=receiver<Graphics>(a);auto &g=d.gl;auto*i=a.GetIsolate();
 if(!d.ensure(i))return;
 auto *p=&d.passes["world"];uint8_t data[4]={};
 if(p->fbo){
  int x=std::clamp(int(arg(a,0)*p->w),0,p->w-1),y=std::clamp(int((1.-arg(a,1))*p->h),0,p->h-1);
  g.BindFramebuffer(GL_READ_FRAMEBUFFER,p->fbo);g.ReadPixels(x,y,1,1,GL_RGBA,GL_UNSIGNED_BYTE,data);g.BindFramebuffer(GL_FRAMEBUFFER,d.fbo);
 }
 auto v=v8::Array::New(i,3);
 for(int k=0;k<3;k++)v->Set(i->GetCurrentContext(),k,v8::Integer::New(i,data[k])).Check();
 a.GetReturnValue().Set(v);
}
void Graphics::resize(Info a){
 auto& d=receiver<Graphics>(a);
 if(!d.ensure(a.GetIsolate()))return;
 const int count=std::clamp(a.Length()>2?iv(a,2):d.max_samples,1,d.max_samples);
 if(d.samples!=count){d.samples=count;d.w=0;}
 if(!d.allocate(iv(a,0),iv(a,1)))fail(a.GetIsolate(),"Framebuffer allocation failed");
 a.GetReturnValue().Set(d.samples);
}
godot::Ref<ImageTexture> Graphics::image(const std::string& pass){auto p=passes.find(pass);return p==passes.end()?godot::Ref<ImageTexture>():p->second.texture;}
godot::Vector2i Graphics::world_size()const{
 auto p=passes.find("world");
 if(p==passes.end())return {};
 return {p->second.w,p->second.h};
}
bool Graphics::pixels(const std::string& pass)const{auto p=passes.find(pass);return p!=passes.end()&&p->second.pixel;}
void Graphics::simple(Info a){
 auto &graphics=*static_cast<Graphics*>(a.GetIsolate()->GetData(1));
 if(!graphics.ensure(a.GetIsolate()))return;
 auto &g=graphics.gl;
 switch(a.Data().As<v8::Int32>()->Value()){
#include "gl_simple.inc"
 }
}


namespace {
size_t pixel_stride(GLenum format,GLenum type){
 size_t cc=0;
 switch(format){
 case 0x1902:case 0x1903:case 0x8d94:case 0x1906:case 0x1909:cc=1;break;
 case 0x8227:case 0x8228:case 0x190a:cc=2;break;
 case 0x1907:case 0x8d98:cc=3;break;
 case 0x1908:case 0x8d99:cc=4;break;
 case 0x84f9:cc=1;break;
 default:return 0;
 }
 switch(type){
 case 0x1400:case 0x1401:return cc;
 case 0x1402:case 0x1403:case 0x140b:return cc*2;
 case 0x1404:case 0x1405:case 0x1406:return cc*4;
 case 0x8033:case 0x8034:case 0x8363:return 2;
 case 0x8368:case 0x8c3b:case 0x8c3e:case 0x84fa:return 4;
 case 0x8dad:return 8;
 default:return 0;
 }
}
}
// GL 4.1 on macOS and some 3.3 drivers do not expose ARB_texture_storage.
// Reserve the same mip chain and faces using the corresponding sized formats.
static bool mutable_storage(GLFunctions &gl,bool volume,GLenum target,int levels,int format,int w,int h,int d){
 if(!valid_size(w,h)||d<1||d>2048||levels<1||levels>15)return false;
 GLenum base=GL_RGBA,type=GL_UNSIGNED_BYTE;
 switch(format){
  case 0x8229:base=0x1903;break;  // R8
  case 0x822b:base=0x8227;break;  // RG8
  case 0x8051:case 0x8c41:base=0x1907;break;
  case 0x822d:case 0x822e:base=0x1903;type=0x1406;break;
  case 0x822f:case 0x8230:base=0x8227;type=0x1406;break;
  case 0x881b:case 0x8815:base=0x1907;type=0x1406;break;
  case 0x881a:case 0x8814:type=0x1406;break;
  case 0x81a5:case 0x81a6:case 0x8cac:base=0x1902;type=format==0x8cac?0x1406:0x1405;break;
  case 0x88f0:case 0x8cad:base=0x84f9;type=format==0x8cad?0x8dad:0x84fa;break;
  case 0x8236:case 0x8234:case 0x8232:base=0x8d94;type=0x1405;break;
  case 0x8d70:case 0x8d76:case 0x8d7c:base=0x8d99;type=0x1405;break;
 }
 for(int level=0;level<levels;level++){
  if(volume)gl.TexImage3D(target,level,format,w,h,d,0,base,type,nullptr);
  else if(target==0x8513){
   for(int f=0;f<6;f++)gl.TexImage2D(0x8515+f,level,format,w,h,0,base,type,nullptr);
  }else gl.TexImage2D(target,level,format,w,h,0,base,type,nullptr);
  w=std::max(w/2,1);h=std::max(h/2,1);
  if(target==0x806f)d=std::max(d/2,1); // 3D, but never array layer count
 }
 gl.TexParameteri(target,0x813d,levels-1); // TEXTURE_MAX_LEVEL
 return true;
}
void Graphics::upload(Info a){
 const int op=iv(a,0);
 const bool array=op>=29;
 int k=array?7:6,tw=iv(a,k),th=iv(a,k+1),td=array?iv(a,k+2):1;
 int target=iv(a,1),level=iv(a,2),internal=iv(a,3),x=iv(a,4),y=iv(a,5),z=array?iv(a,6):0;
 k+=array?3:2;
 int format=iv(a,k),type=iv(a,k+1);
 auto *i=a.GetIsolate();Bytes data(a[k+2]);
 if(!valid_size(tw,th)||td<1||td>2048||uint64_t(tw)*th*td>134217728){fail(i,"Invalid texture dimensions");return;}
 std::unique_ptr<stbi_uc,decltype(&stbi_image_free)> atlas(nullptr,stbi_image_free);
 if(a[k+2]->IsString()){
  const auto key=utf(i,a[k+2]);
  if(array||(key!="normal"&&key!="color")||type!=GL_UNSIGNED_BYTE||format!=GL_RGBA||
     (tw!=2048&&tw!=4096)||tw!=th){
   fail(i,"Unsupported scan texture transfer");return;
  }
  auto raw=godot::FileAccess::get_file_as_bytes(key=="color"?
    "res://runtime/assets/scan/color.jpg.bin":"res://runtime/assets/scan/normal.jpg.bin");
  int w=0,h=0,c=0;
  if(!raw.is_empty()&&raw.size()<=INT_MAX)
   atlas.reset(stbi_load_from_memory(raw.ptr(),int(raw.size()),&w,&h,&c,4));
  if(!atlas||w!=4096||h!=4096){fail(i,"Missing or invalid scan texture");return;}
  data.p=atlas.get();
  // The minimum ES 3.0 texture size is 2048. Only downsample when the
  // driver cannot address the full atlas. No device-name overrides.
  if(tw<w){
   for(int v=0;v<th;v++)for(int u=0;u<tw;u++){
    auto from=data.p+(v*w+u)*8, to=data.p+(v*tw+u)*4;
    for(int j=0;j<4;j++)to[j]=uint8_t((from[j]+from[4+j]+from[4*w+j]+from[4*w+4+j]+2)/4);
   }
  }
  data.n=size_t(tw)*th*4;
 }
 if(!a[k+2]->IsNullOrUndefined()){
  size_t bpp=pixel_stride(format,type);
  size_t line=(size_t(row?row:tw)*bpp+unpack-1)&~size_t(unpack-1);
  size_t first=size_t(skipY)*line+size_t(skipX)*bpp;
  size_t required=first+(size_t(td)*th-1)*line+tw*bpp;
  if(!bpp||!data.shift(iv(a,k+3))||data.n<required){
   fail(i,"Invalid texture data ("+std::to_string(data.n)+" bytes for "+std::to_string(tw)+"x"+std::to_string(th)+")");return;
  }
  if(!array&&(flip||premultiply)&&data.p){
   // Decoded image/canvas pixels are fresh, single-use views. Flip them
   // in place with one row of scratch instead of retaining a second atlas.
   // The application's typed arrays must remain byte-for-byte unchanged.
   const size_t rowbytes=bpp*tw;
   const bool disposable=a[k+4]->IsTrue()&&line>=rowbytes;
   if(disposable){
    if(flip){
     staging.resize(rowbytes);
     for(int r=0;r<th/2;r++){
      auto lo=data.p+first+line*r,hi=data.p+first+line*(th-1-r);
      memcpy(staging.data(),lo,rowbytes);memcpy(lo,hi,rowbytes);memcpy(hi,staging.data(),rowbytes);
     }
    }
   }else{
    staging.resize(required);
    for(int r=0;r<th;r++)
     memcpy(staging.data()+first+line*r,data.p+first+line*(flip?th-1-r:r),rowbytes);
    data.p=staging.data();
   }
   if(premultiply&&format==GL_RGBA&&type==GL_UNSIGNED_BYTE){
    for(int r=0;r<th;r++){
     auto dst=data.p+first+line*r;
     for(int j=0;j<tw*4;j+=4)for(int c=0;c<3;++c)dst[j+c]=uint8_t((int(dst[j+c])*dst[j+3]+127)/255);
    }
   }
  }
 }else if(op==28||op==30){fail(i,"Missing image sub-data");return;}
 switch(op){
 case 27:gl.TexImage2D(target,level,internal,tw,th,0,format,type,data.p);break;
 case 28:gl.TexSubImage2D(target,level,x,y,tw,th,format,type,data.p);break;
 case 29:gl.TexImage3D(target,level,internal,tw,th,td,0,format,type,data.p);break;
 case 30:gl.TexSubImage3D(target,level,x,y,z,tw,th,td,format,type,data.p);break;
 }
}
void Graphics::command(Info a){
 auto& d=receiver<Graphics>(a);auto&g=d.gl;auto*i=a.GetIsolate();
 if(!d.ensure(i))return;
 auto ret=a.GetReturnValue();
 const int op=iv(a,0),a1=op==22?0:iv(a,1);
 if(op>=60&&op<=74){
  Bytes b(a[2]);if(!b.n)return;
  if(b.n%4||b.step!=4){fail(i,"Invalid uniform vector");return;}
  const auto n=GLsizei(b.n/4);auto *v=b.p;
  switch(op){
#define UNIFORM(OP,K,T,S) case OP:g.Uniform##K##S(a1,n/K,reinterpret_cast<const T*>(v));return
   UNIFORM(60,1,GLfloat,fv);UNIFORM(61,2,GLfloat,fv);UNIFORM(62,3,GLfloat,fv);UNIFORM(63,4,GLfloat,fv);
   UNIFORM(64,1,GLint,iv);UNIFORM(65,2,GLint,iv);UNIFORM(66,3,GLint,iv);UNIFORM(67,4,GLint,iv);
   UNIFORM(68,1,GLuint,uiv);UNIFORM(69,2,GLuint,uiv);UNIFORM(70,3,GLuint,uiv);UNIFORM(71,4,GLuint,uiv);
#undef UNIFORM
   case 72:g.UniformMatrix2fv(a1,n/4,0,(GLfloat*)v);return;
   case 73:g.UniformMatrix3fv(a1,n/9,0,(GLfloat*)v);return;
   case 74:g.UniformMatrix4fv(a1,n/16,0,(GLfloat*)v);return;
  }
 }
 auto cint=[&](int k){return iv(a,k);};
 switch(op){
 case 0:{
  auto caps=v8::Object::New(i);
  set(i,caps,"renderer",str(i,cstring(g.GetString(GL_RENDERER))));
  set(i,caps,"vendor",str(i,cstring(g.GetString(GL_VENDOR))));
  set(i,caps,"version",str(i,cstring(g.GetString(0x1f02))));
  set(i,caps,"glsl",str(i,cstring(g.GetString(GL_SHADING_LANGUAGE_VERSION))));
  set(i,caps,"es",v8::Boolean::New(i,d.ctx.es));
  set(i,caps,"samples",v8::Integer::New(i,d.samples));
  bool linear=!d.ctx.es,floatColor=linear,anisotropic=false;
  int count=0;g.GetIntegerv(GL_NUM_EXTENSIONS,&count);
  for(int n=0;n<count;n++){
   std::string ext=cstring(g.GetStringi(0x1f03,n));
   if(ext=="GL_EXT_texture_filter_anisotropic"||ext=="GL_ARB_texture_filter_anisotropic")anisotropic=true;
   if(ext=="GL_EXT_color_buffer_float")floatColor=true;
   if(ext=="GL_OES_texture_float_linear")linear=true;
   if(d.ctx.es&&ext=="GL_EXT_multisampled_render_to_texture"){
    d.attach_ms=reinterpret_cast<AttachMS>(d.ctx.lookup("glFramebufferTexture2DMultisampleEXT"));
    d.store_ms=reinterpret_cast<StoreMS>(d.ctx.lookup("glRenderbufferStorageMultisampleEXT"));
   }
  }
  float filter=0;if(anisotropic)g.GetFloatv(34047,&filter);
  set(i,caps,"floatColor",v8::Boolean::New(i,floatColor));
  set(i,caps,"floatLinear",v8::Boolean::New(i,linear));
  set(i,caps,"maxFilter",v8::Number::New(i,filter));
  ret.Set(caps);break;
 }
 case 1:{
  if(a1==GL_UNPACK_FLIP_Y_WEBGL){ret.Set(d.flip);break;}
  if(a1==GL_UNPACK_PREMULTIPLY_ALPHA_WEBGL){ret.Set(d.premultiply);break;}
  GLint v[16]={};
  if(a1==0x86a3||a1==0x8df8||a1==0x87ff){ret.Set(v8::Array::New(i,0));break;}
  g.GetIntegerv(a1,v);
  int n=(a1==0x0ba2||a1==0x0c10||a1==0x0c23)?4:((a1==0x0d3a||a1==0x846e||a1==0x846d)?2:1);
  if(n>1){
   auto values=v8::Array::New(i,n);for(int h=0;h<n;h++)values->Set(i->GetCurrentContext(),h,v8::Integer::New(i,v[h])).Check();
   ret.Set(values);
  }else if(a1==GL_FRAMEBUFFER_BINDING&&GLuint(v[0])==d.default_target())ret.SetNull();
  else ret.Set(v[0]);
  break;
 }
 case 2:{GLuint name=cint(2);g.BindFramebuffer(a1,name?name:d.default_target());break;}
 case 3:g.BindAttribLocation(a1,cint(2),utf(i,a[3]).c_str());break;
 case 4:case 5:{
  int length=0,size=0;GLenum type=0;char name[1024];
  auto fn=op==4?g.GetActiveAttrib:g.GetActiveUniform;
  fn(a1,cint(2),sizeof(name),&length,&size,&type,name);
  if(!length){ret.SetNull();break;}
  auto obj=v8::Object::New(i);set(i,obj,"size",v8::Integer::New(i,size));
  set(i,obj,"type",v8::Integer::NewFromUnsigned(i,type));set(i,obj,"name",str(i,name,length));ret.Set(obj);break;
 }
 case 6:ret.Set(g.GetAttribLocation(a1,utf(i,a[2]).c_str()));break;
 case 7:ret.Set(g.GetUniformLocation(a1,utf(i,a[2]).c_str()));break;
 case 8:case 9:{
  int k=cint(2),v=0;
  if(op==8)g.GetProgramiv(a1,k,&v);else g.GetShaderiv(a1,k,&v);
  if(k==GL_LINK_STATUS||k==GL_COMPILE_STATUS||k==GL_VALIDATE_STATUS||k==0x8b80)ret.Set(bool(v));
  else ret.Set(v);
  break;
 }
 case 10:{auto s=utf(i,a[2]);auto*p=s.c_str();g.ShaderSource(a1,1,&p,nullptr);break;}
 case 11:case 12:case 13:{
  int n=0,got=0;
  if(op==11)g.GetProgramiv(a1,GL_INFO_LOG_LENGTH,&n);
  else g.GetShaderiv(a1,op==13?GL_SHADER_SOURCE_LENGTH:GL_INFO_LOG_LENGTH,&n);
  if(n<=1){ret.Set(v8::String::Empty(i));break;}
  std::vector<GLchar> buf(n);
  if(op==11)g.GetProgramInfoLog(a1,n,&got,buf.data());
  else if(op==12)g.GetShaderInfoLog(a1,n,&got,buf.data());
  else g.GetShaderSource(a1,n,&got,buf.data());
  ret.Set(str(i,buf.data(),got));break;
 }
 case 14:ret.Set(g.GetUniformBlockIndex(a1,utf(i,a[2]).c_str()));break;
 case 15:case 16:{
  if(op==15&&a[2]->IsNumber()){
   g.BufferData(a1,integer(i,a[2]),nullptr,cint(3));break;
  }
  Bytes b(a[op==15?2:3]);size_t count=cint(5);
  if(!b.shift(cint(4))||count>b.n/b.step){fail(i,"Buffer bounds");return;}
  const auto n=count?count*b.step:b.n;
  if(op==15)g.BufferData(a1,n,b.p,cint(3));else g.BufferSubData(a1,integer(i,a[2]),n,b.p);
  break;
 }
 case 17:{
  int v=cint(2);
  if(a1==GL_UNPACK_FLIP_Y_WEBGL){d.flip=v!=0;break;}
  if(a1==GL_UNPACK_PREMULTIPLY_ALPHA_WEBGL){d.premultiply=v!=0;break;}
  if(a1==GL_UNPACK_COLORSPACE_CONVERSION_WEBGL)break;
  if(a1==GL_UNPACK_ALIGNMENT){if(v!=1&&v!=2&&v!=4&&v!=8)break;d.unpack=v;}
  if(a1==GL_UNPACK_ROW_LENGTH||a1==GL_UNPACK_SKIP_ROWS||a1==GL_UNPACK_SKIP_PIXELS){
   if(v<0||v>65536)break;
   if(a1==GL_UNPACK_ROW_LENGTH)d.row=v;
   else if(a1==GL_UNPACK_SKIP_ROWS)d.skipY=v;
   else d.skipX=v;
  }
  if((a1==GL_UNPACK_IMAGE_HEIGHT||a1==GL_UNPACK_SKIP_IMAGES||a1==GL_PACK_ROW_LENGTH||a1==0x0d03||a1==0x0d04)&&v)break;
  g.PixelStorei(a1,v);break;
 }
 case 18:g.VertexAttribPointer(a1,cint(2),cint(3),cint(4),cint(5),(const void*)integer(i,a[6]));break;
 case 19:g.VertexAttribIPointer(a1,cint(2),cint(3),cint(5),(const void*)integer(i,a[6]));break;
 case 20:g.DrawElements(a1,cint(2),cint(3),(const void*)integer(i,a[4]));break;
 case 21:g.DrawElementsInstanced(a1,cint(2),cint(3),(const void*)integer(i,a[4]),cint(5));break;
 case 22:{
  Bytes b(a[1]);if(!b.n||b.step!=4)break;
  auto *data=(GLenum*)b.p;
  if(b.n==4&&data[0]==GL_BACK){GLenum dst=GL_COLOR_ATTACHMENT0;g.DrawBuffers(1,&dst);}
  else g.DrawBuffers(b.n/4,data);
  break;
 }
 case 23:{Bytes b(a[2]);if(g.InvalidateFramebuffer&&b.step==4)g.InvalidateFramebuffer(a1,b.n/4,(GLenum*)b.p);break;}
 case 24:case 25:{Bytes b(a[3]);if(b.n<16)break;if(op==24)g.ClearBufferiv(a1,cint(2),(GLint*)b.p);else g.ClearBufferuiv(a1,cint(2),(GLuint*)b.p);break;}
 case 26:{
  auto tw=cint(3),th=cint(4);Bytes b(a[7]);int pack=4;g.GetIntegerv(GL_PACK_ALIGNMENT,&pack);
  const auto bpp=pixel_stride(cint(5),cint(6));
  if(!valid_size(tw,th)||!bpp||((tw*bpp+pack-1)&~size_t(pack-1))*(th-1)+tw*bpp>b.n){
   fail(i,"Invalid pixel read");break;
  }
  g.ReadPixels(a1,cint(2),tw,th,cint(5),cint(6),b.p);break;
 }
 case 27:case 28:case 29:case 30:d.upload(a);break;
 case 31:if(g.ClearDepthf)g.ClearDepthf(arg(a,1));else if(auto f=d.ctx.lookup("glClearDepth"))((void(*)(double))f)(arg(a,1));break;
 case 32:
  if(g.TexStorage2D)g.TexStorage2D(a1,cint(2),cint(3),cint(4),cint(5));
  else if(!mutable_storage(g,false,a1,cint(2),cint(3),cint(4),cint(5),1))fail(i,"Invalid texture dimensions");
  break;
 case 33:
  if(g.TexStorage3D)g.TexStorage3D(a1,cint(2),cint(3),cint(4),cint(5),cint(6));
  else if(!mutable_storage(g,true,a1,cint(2),cint(3),cint(4),cint(5),cint(6)))fail(i,"Invalid 3D texture dimensions");
  break;
 case 34:break;
#define OBJECT(K,T) case 40+K:{GLuint b=0;g.Gen##T##s(1,&b);ret.Set(b);break;} case 50+K:{GLuint b=a1;g.Delete##T##s(1,&b);break;}
 OBJECT(0,Buffer) OBJECT(1,Texture) OBJECT(2,VertexArray) OBJECT(3,Framebuffer) OBJECT(4,Renderbuffer)
#undef OBJECT
 default:fail(i,"Unknown drawing operation");
 }
}
} // namespace undy
