// Test shell for the game's V8 build or a Node host with WebAssembly.
#ifdef UNDYING_NODE_TEST
#include <node.h>
#endif
#include "../solver.h"
#include <libplatform/libplatform.h>
#include <cstdlib>
#include <v8-profiler.h>
#include <ctime>
#include <fstream>
#include <iostream>
#include <sstream>

using namespace v8;
using Args = FunctionCallbackInfo<Value>;

void print(const Args &args) {
    for(int i=0;i<args.Length();i++)
        std::cout << (i ? " " : "") << *String::Utf8Value(args.GetIsolate(),args[i]);
    std::cout << std::endl;
}

void cpu(const Args &args) {
#ifdef CLOCK_THREAD_CPUTIME_ID
    timespec time{};
    clock_gettime(CLOCK_THREAD_CPUTIME_ID,&time);
    args.GetReturnValue().Set(double(time.tv_sec)*1e6+time.tv_nsec/1e3);
#else
    args.GetReturnValue().Set(double(std::clock())*1e6/CLOCKS_PER_SEC);
#endif
}

// Use the same diagnostic checksum for every backend in this process.
void checksum(const Args &args) {
    uint64_t hash=14695981039346656037ull;
    auto update=[&](const uint8_t *data,size_t n) {
        for(size_t i=0;i<n;i++) hash=(hash^data[i])*1099511628211ull;
    };
    if(args[0]->IsArrayBufferView()) {
        auto view=args[0].As<ArrayBufferView>();
        auto store=view->Buffer()->GetBackingStore();
        update(static_cast<uint8_t*>(store->Data())+view->ByteOffset(),view->ByteLength());
    } else {
        String::Utf8Value str(args.GetIsolate(),args[0]);
        update(reinterpret_cast<const uint8_t*>(*str),str.length());
    }
    args.GetReturnValue().Set(String::NewFromUtf8(args.GetIsolate(),std::to_string(hash).c_str()).ToLocalChecked());
}

void report(const CpuProfileNode *node, const std::string &parent) {
    std::string name = std::string(node->GetFunctionNameStr()) + "@" + std::to_string(node->GetLineNumber());
    if(node->GetHitCount()) std::cerr << node->GetHitCount() << " " << name << " " << parent << '\n';
    for(int i=0;i<node->GetChildrenCount();i++) report(node->GetChild(i),name);
}

void startProfile(const Args &args) {
    auto profiler=static_cast<CpuProfiler*>(args.Data().As<External>()->Value());
    profiler->StartProfiling(String::Empty(args.GetIsolate()));
}

void endProfile(const Args &args) {
    auto profiler=static_cast<CpuProfiler*>(args.Data().As<External>()->Value());
    auto profile=profiler->StopProfiling(String::Empty(args.GetIsolate()));
    report(profile->GetTopDownRoot(),"root");
    profile->Delete();
}

bool execute(Isolate *iso,const char *path) {
    Isolate::Scope isolateScope(iso);
    HandleScope handles(iso);
#ifdef UNDYING_NODE_TEST
    auto context=node::NewContext(iso);
    if (context.IsEmpty()) return false;
#else
    auto context=Context::New(iso);
#endif
    Context::Scope scope(context);
    install_solver(iso,context);
    auto add=[&](const char *name, FunctionCallback fn) {
        context->Global()->Set(context,String::NewFromUtf8(iso,name).ToLocalChecked(),
                              Function::New(context,fn).ToLocalChecked()).Check();
    };
    add("print",print);
    add("cpu",cpu);
    add("checksumBytes",checksum);
    std::unique_ptr<CpuProfiler,void(*)(CpuProfiler*)> profiler(nullptr,[](auto *p){p->Dispose();});
    if(std::getenv("SOLVER_PROFILE")) {
        profiler.reset(CpuProfiler::New(iso));
        profiler->SetSamplingInterval(500);
        auto data = External::New(iso,profiler.get());
        context->Global()->Set(context,String::NewFromUtf8Literal(iso,"startProfile"),
                              Function::New(context,startProfile,data).ToLocalChecked()).Check();
        context->Global()->Set(context,String::NewFromUtf8Literal(iso,"endProfile"),
                              Function::New(context,endProfile,data).ToLocalChecked()).Check();
    }
    TryCatch error(iso);
    std::ifstream file(path);
    if(!file) return false;
    std::ostringstream src;
    src << file.rdbuf();
    Local<Script> script;
    Local<Value> result;
    if(Script::Compile(context,String::NewFromUtf8(iso,src.str().c_str()).ToLocalChecked()).ToLocal(&script)
       &&script->Run(context).ToLocal(&result)) return true;
    std::cerr<<*String::Utf8Value(iso,error.Exception())<<std::endl;
    if(error.StackTrace(context).ToLocal(&result))
        std::cerr<<*String::Utf8Value(iso,result)<<std::endl;
    return false;
}

#ifdef UNDYING_NODE_TEST
// The Linux Node 22.22.2 binaries name these two exports sin and cos.
// Keep the JS, Wasm and C++ versions on this host's identical trig functions.
#if V8_MAJOR_VERSION == 12 && V8_MINOR_VERSION == 4 && V8_BUILD_NUMBER == 254 && V8_PATCH_LEVEL == 21 && !defined(SOLVER_MATH_CALLBACKS)
namespace v8::base::ieee754 {
double sin(double);
double cos(double);
double fdlibm_sin(double x) { return sin(x); }
double fdlibm_cos(double x) { return cos(x); }
}
#endif

static void run_test(const Args &args) {
    if(args.Length()!=1 || !args[0]->IsString()) return;
    auto iso=args.GetIsolate();
    String::Utf8Value path(iso,args[0]);
    args.GetReturnValue().Set(execute(iso,*path));
}
// The continuity harness uses Node's real file helpers and runs one
// case per process. Keep run() isolated for the numerical comparisons.
static void install_test(const Args &args) {
    auto iso=args.GetIsolate();
    install_solver(iso,iso->GetCurrentContext());
}
NODE_MODULE_INIT() {
    NODE_SET_METHOD(exports,"install",install_test);
    NODE_SET_METHOD(exports,"run",run_test);
}
#else
int main(int argc,char **argv) {
    if(argc<2) return 2;
    V8::SetFlagsFromCommandLine(&argc,argv,true);
    auto platform=platform::NewDefaultPlatform();
    V8::InitializePlatform(platform.get());
    V8::Initialize();
    Isolate::CreateParams params;
    params.array_buffer_allocator=ArrayBuffer::Allocator::NewDefaultAllocator();
    int rc=0;
    for(int i=1;i<argc;i++) {
        auto iso=Isolate::New(params);
        if(!execute(iso,argv[i])) rc=1;
        iso->Dispose();
        if(rc) break;
    }
    delete params.array_buffer_allocator;
    V8::Dispose();
    V8::DisposePlatform();
    return rc;
}
#endif
