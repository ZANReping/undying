#include "canvas.hpp"
// Reuse the solver test shell and its single-isolate lifetime.
struct TestCanvasScope {
    undy::CanvasLibrary canvas;
    explicit TestCanvasScope(v8::Isolate *iso) {
        canvas.install(iso);
        undy::expose(iso,"__readFile",[](undy::Info args){
            auto *i=args.GetIsolate();
            auto name=undy::utf(i,args[0]);
            if(name=="font.ttf")name="native/runtime/font.ttf.bin";
            else if(name.find("assets/scan/")!=0||name.find("..")!=std::string::npos)
                return undy::fail(i,"Unexpected test input");
            std::ifstream file(name,std::ios::binary|std::ios::ate);
            if(!file)return undy::fail(i,"Missing "+name);
            auto n=file.tellg();
            file.seekg(0);
            auto b=v8::ArrayBuffer::New(i,size_t(n));
            file.read(static_cast<char*>(b->Data()),n);
            args.GetReturnValue().Set(b);
        },nullptr);
    }
    ~TestCanvasScope(){canvas.shutdown();}
};
