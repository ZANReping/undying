// A single-owner script runtime. GL work lives on Godot's main rendering
// thread. No downloaded code, scripting console, browser UI or local server.
#include "graphics.hpp"
#include "canvas.hpp"
#include "../core/solver.h"
#include <libplatform/libplatform.h>
#include <godot_cpp/godot.hpp>
#include <godot_cpp/core/class_db.hpp>
#include <godot_cpp/classes/engine.hpp>
#include <godot_cpp/classes/file_access.hpp>
#include <godot_cpp/classes/marshalls.hpp>
#include <godot_cpp/classes/ref_counted.hpp>
#include <godot_cpp/variant/utility_functions.hpp>
#include <chrono>
#if defined(__APPLE__)
#include <TargetConditionals.h>
#endif
namespace undy {
using godot::String;
using godot::UtilityFunctions;
using godot::PackedByteArray;
using godot::ClassDB;
using Clock=std::chrono::steady_clock;
namespace {
std::unique_ptr<v8::Platform> platform;
String text(const std::string &s){return String::utf8(s.data(),s.size());}
auto bytes(const String& s){return godot::FileAccess::get_file_as_bytes("res://runtime/"+s+".bin");}
Str js_string(Isolate*i,const String&s){auto st=s.utf8();return str(i,st.get_data(),int(st.length()));}
void log_msg(Info a){
 std::string line="[Game]";for(int j=0;j<a.Length();j++){line+=" ";line+=utf(a.GetIsolate(),a[j]);}
 UtilityFunctions::print(text(line));
}
void from_base64(Info a){
 auto*i=a.GetIsolate();auto b=godot::Marshalls::get_singleton()->base64_to_raw(text(utf(i,a[0])));
 if(!b.size()){a.GetReturnValue().Set(v8::String::Empty(i));return;}
 a.GetReturnValue().Set(v8::String::NewFromOneByte(i,b.ptr(),v8::NewStringType::kNormal,int(b.size())).ToLocalChecked());
}
void to_base64(Info a){
 auto*i=a.GetIsolate();auto s=a[0]->ToString(i->GetCurrentContext()).ToLocalChecked();
 PackedByteArray b;b.resize(s->Length());
 if(!b.size()){a.GetReturnValue().Set(v8::String::Empty(i));return;}
 s->WriteOneByte(i,b.ptrw(),0,s->Length(),v8::String::NO_NULL_TERMINATION);
 a.GetReturnValue().Set(js_string(i,godot::Marshalls::get_singleton()->raw_to_base64(b)));
}
void read_asset(Info a){
 auto *i=a.GetIsolate();std::string path=utf(i,a[0]);
 if((path!="font.ttf"&&path.compare(0,7,"assets/")!=0)||path.find("..")!=std::string::npos||
  path.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-/")!=std::string::npos){
  fail(i,"Invalid local asset path");return;
 }
 auto raw=bytes(text(path));
 if(raw.is_empty()){fail(i,"Missing local asset "+path);return;}
 a.GetReturnValue().Set(copy_buffer(i,raw.ptr(),raw.size()));
}
}
class UndyingRuntime final:public godot::RefCounted {
 GDCLASS(UndyingRuntime,godot::RefCounted)
 Isolate *isolate=nullptr;
 std::unique_ptr<v8::ArrayBuffer::Allocator> allocator;
 v8::Global<v8::Context> context;
 godot::PackedStringArray messages;
 String problem;
 Graphics graphics;
 CanvasLibrary canvas;
 Clock::time_point start;
 double now()const{return std::chrono::duration<double,std::milli>(Clock::now()-start).count();}
 static void millis(Info a){a.GetReturnValue().Set(receiver<UndyingRuntime>(a).now());}
 static void enqueue(Info a){receiver<UndyingRuntime>(a).messages.push_back(text(utf(a.GetIsolate(),a[0])));}
 void error(const std::string& msg){
  if(!problem.is_empty())return;
  problem=text(msg);UtilityFunctions::push_error(problem);
 }
 static void promise_error(v8::PromiseRejectMessage message){
  if(message.GetEvent()!=v8::kPromiseRejectWithNoHandler)return;
  auto *i=message.GetPromise()->GetIsolate();auto *self=static_cast<UndyingRuntime*>(i->GetData(0));
  if(!self)return;
  auto value=message.GetValue();auto s=utf(i,value);
  if(value->IsObject())s+="\n"+utf(i,undy::get(i,value.As<v8::Object>(),"stack"));
  self->error("Async: "+s);
 }
 bool checked(v8::TryCatch &caught){
  if(!caught.HasCaught())return problem.is_empty();
  std::string msg=utf(isolate,caught.Exception());auto area=caught.Message();
  if(!area.IsEmpty()){
   msg+="\n"+utf(isolate,area->GetScriptOrigin().ResourceName())+"@"+std::to_string(area->GetLineNumber(isolate->GetCurrentContext()).FromMaybe(0));
  }
  Val stack;
  if(caught.StackTrace(isolate->GetCurrentContext()).ToLocal(&stack))msg+="\n"+utf(isolate,stack);
  error(msg);
  return false;
 }
 bool load(const char *name){
  auto*i=isolate;v8::HandleScope pool(i);v8::TryCatch caught(i);
  auto raw=bytes(text(name));auto ctx=i->GetCurrentContext();
  if(raw.is_empty()){error(std::string("Missing script ")+name);return false;}
  auto code=str(i,(const char*)raw.ptr(),int(raw.size()));v8::ScriptOrigin filename(str(i,name));
  v8::Local<v8::Script> script;Val result;
  if(!v8::Script::Compile(ctx,code,&filename).ToLocal(&script)||!script->Run(ctx).ToLocal(&result)){
   if(checked(caught))error(std::string("Could not execute ")+name);
   return false;
  }
  return checked(caught);
 }
 template<typename Fn>bool in_context(Fn work,bool draw){
  auto*i=isolate;
  if(!i||!problem.is_empty())return false;
  v8::Isolate::Scope scope(i);v8::HandleScope pool(i);
  auto ctx=context.Get(i);v8::Context::Scope use(ctx);
  if(draw&&!graphics.enter()){error("Unable to make the rendering device current");return false;}
  v8::TryCatch caught(i);
  work(i,ctx);
  i->PerformMicrotaskCheckpoint();
  for(int k=0;k<4&&v8::platform::PumpMessageLoop(platform.get(),i);k++){}
  if(draw)graphics.leave();
  return checked(caught);
 }
 bool call(const char *name,int argc,Val *args,Val& out){
  auto ctx=isolate->GetCurrentContext();auto f=undy::get(isolate,ctx->Global(),name);
  if(!f->IsFunction()){error(std::string("Missing game entry ")+name);return false;}
  return f.As<v8::Function>()->Call(ctx,ctx->Global(),argc,args).ToLocal(&out);
 }
 String read(const char *name){
  String value;
  in_context([&](Isolate*i,auto){
   Val out;if(call(name,0,nullptr,out))value=text(utf(i,out));
  },false);
  return value;
 }
protected:
 static void _bind_methods(){
#define BIND_API(k) ClassDB::bind_method(godot::D_METHOD(#k),&UndyingRuntime::k)
  BIND_API(prepare);BIND_API(load_stage);BIND_API(boot);BIND_API(step);BIND_API(state);
  BIND_API(begin_boot);BIND_API(next_stage);
  BIND_API(save_json);BIND_API(image);BIND_API(pixels);BIND_API(drain);BIND_API(failure);
  BIND_API(device);BIND_API(shutdown);BIND_API(trim_memory);BIND_API(heap_bytes);
#undef BIND_API
 }
public:
 bool prepare(){
  if(isolate)return false;
  problem=String();
  start=Clock::now();
  if(!platform){
#if defined(__APPLE__) && TARGET_OS_IOS
   v8::V8::SetFlagsFromString("--jitless");
#endif
   platform=v8::platform::NewDefaultPlatform(2);
   v8::V8::InitializePlatform(platform.get());v8::V8::Initialize();
  }
  v8::Isolate::CreateParams params;
  allocator.reset(v8::ArrayBuffer::Allocator::NewDefaultAllocator());
  params.array_buffer_allocator=allocator.get();
  isolate=Isolate::New(params);
  isolate->SetData(0,this);
  isolate->SetPromiseRejectCallback(promise_error);
  v8::Isolate::Scope s(isolate);v8::HandleScope h(isolate);
  context.Reset(isolate,v8::Context::New(isolate));
  return in_context([&](Isolate*i,auto ctx){
   expose(i,"__millis",millis,this);expose(i,"__log",log_msg,this);
   expose(i,"__audio",enqueue,this);expose(i,"__platform",enqueue,this);
   expose(i,"__readFile",read_asset,this);
   expose(i,"btoa",to_base64,this);expose(i,"atob",from_base64,this);
   install_solver(i,ctx);canvas.install(i);
   if(!load("bootstrap.js")||!load("calls.js"))return;
   if(!graphics.init(i)){error(graphics.error);return;}
   UtilityFunctions::print("[Undying] ",device());
  },false);
 }
 bool load_stage(int stage){
  return in_context([&](Isolate*,auto){
   switch(stage){
    case 0:if(load("canvas.js"))load("three.js");break;
    case 1:if(load("gl.js"))load("core.js");break;
    case 2:load("gameplay.js");break;
    default:error("Invalid resource stage");
   }
  },stage==1);
 }
 bool boot(int w,int h,bool touch,const String &json){
  return in_context([&](Isolate*i,auto){
   Val args[]={v8::Integer::New(i,w),v8::Integer::New(i,h),v8::Boolean::New(i,touch),js_string(i,json)};
   Val result;if(!call("nativeBoot",4,args,result))return;
   if(call("nativeReady",0,nullptr,result)&&!result->IsTrue())error("Game initialization incomplete");
  },true);
 }
 bool begin_boot(int w,int h,bool touch,const String &json,double density){
  return in_context([&](Isolate*i,auto ctx){
   undy::set(i,ctx->Global(),"__stepLoad",v8::True(i));
   Val args[]={v8::Integer::New(i,w),v8::Integer::New(i,h),v8::Boolean::New(i,touch),js_string(i,json),v8::Number::New(i,density)};
   Val result;call("nativeBoot",5,args,result);
  },true);
 }
 String next_stage(){
  String key;
  in_context([&](Isolate*i,auto){
   Val value;if(call("nativeAdvance",0,nullptr,value))key=text(utf(i,value));
  },true);
  return key;
 }
 bool step(const String& batch,bool advance){
  return in_context([&](Isolate*i,auto){
   Val out;
   if(!batch.is_empty()){
    Val events[]={js_string(i,batch)};
    if(!call("__eventBatch",1,events,out))return;
   }
   if(advance){
    Val args[]={v8::Number::New(i,now())};
    call("nativeTick",1,args,out);
   }
  },advance);
 }
 String state(){return read("nativeState");}
 String save_json(){return read("nativeSave");}
 godot::Ref<godot::ImageTexture> image(const String &key){return graphics.image(key.utf8().get_data());}
 bool pixels()const{return graphics.pixels("world");}
 godot::PackedStringArray drain(){auto result=messages;messages.clear();return result;}
 String failure()const{return problem;}
 String device()const{return text(graphics.description);}
 int64_t heap_bytes(){
  if(!isolate)return 0;
  v8::HeapStatistics stats;isolate->GetHeapStatistics(&stats);
  return static_cast<int64_t>(stats.used_heap_size()+stats.external_memory());
 }
 void trim_memory(){if(isolate)isolate->LowMemoryNotification();}
 void shutdown(){
  if(!isolate)return;
  auto *i=isolate;isolate=nullptr;
  {
   v8::Isolate::Scope scope(i);v8::HandleScope handles(i);
   canvas.shutdown();context.Reset();i->SetData(0,nullptr);i->SetData(1,nullptr);
  }
  i->Dispose();allocator.reset();
  messages.clear();graphics.shutdown();
 }
 ~UndyingRuntime() override {shutdown();}
};
void initialize(godot::ModuleInitializationLevel level){
 if(level==godot::MODULE_INITIALIZATION_LEVEL_SCENE)GDREGISTER_CLASS(UndyingRuntime);
}
void terminate(godot::ModuleInitializationLevel level){
 if(level==godot::MODULE_INITIALIZATION_LEVEL_SCENE&&platform){
  v8::V8::Dispose();v8::V8::DisposePlatform();platform.reset();
 }
}
}
extern "C" GDExtensionBool GDE_EXPORT undying_library_init(GDExtensionInterfaceGetProcAddress get_proc,
    GDExtensionClassLibraryPtr lib,GDExtensionInitialization* init){
 godot::GDExtensionBinding::InitObject obj(get_proc,lib,init);
 obj.register_initializer(undy::initialize);obj.register_terminator(undy::terminate);
 obj.set_minimum_library_initialization_level(godot::MODULE_INITIALIZATION_LEVEL_SCENE);
 return obj.init();
}
