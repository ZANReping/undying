#include <node.h>
#include <ctime>
void sample(const v8::FunctionCallbackInfo<v8::Value> &args) {
    timespec t{};
    clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t);
    args.GetReturnValue().Set(static_cast<double>(t.tv_sec)*1e6+t.tv_nsec*1e-3);
}
NODE_MODULE_INIT(){ NODE_SET_METHOD(exports,"sample",sample); }
